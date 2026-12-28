"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { SYNC_SOURCES } from "@/db/options";
import { auditLog } from "@/db/schema";
import { changePassword, login, logout } from "@/server/auth";
import { revertEntries } from "@/server/changes";
import { planImport, runImport, type ImportKind, type ImportPlan, type PlanResult } from "@/server/csv";
import { clearData, type ClearScope } from "@/server/catalogue";
import { findSubject, getContent, saveContent, savePhoto } from "@/server/content";
import { createCoverage, updateCoverage } from "@/server/coverage";
import { createSatellite, deleteSatellite, updateSatellite } from "@/server/satellites";
import { clearSessionCookie, getSession, readToken, requireAdmin, setSessionCookie } from "@/server/session";
import { gcatFileKind, type GcatFiles } from "@/server/sync/gcat";
import { decide, type Decision } from "@/server/sync/review";
import { runSync, type SyncResult } from "@/server/sync/run";
import { isLinesFile, isVisualFile } from "@/server/sync/sky";
import {
  findNearDuplicates,
  parseFilter,
  patchTransponders,
  saveTransponder,
  type BulkPatch,
  type Selection,
} from "@/server/transponders";
import { channelList, contentFields, coverageFields, invalidFields, satelliteFields, slugSchema, transponderFields } from "@/server/validation";
import { text } from "./text";

export type FormState = {
  /** Changes with every answer, so that a form can show its values again. */
  id: string;
  ok?: string;
  error?: string;
  invalid?: string[];
  values?: Record<string, string | string[]>;
  duplicates?: string[];
} | null;

const answer = (state: Omit<NonNullable<FormState>, "id">): FormState => ({ id: crypto.randomUUID(), ...state });

/** What was typed, to fill the form again after an error. */
function typedValues(form: FormData): Record<string, string | string[]> {
  const values: Record<string, string | string[]> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$")) continue;
    const all = form.getAll(key).filter((value) => typeof value === "string");
    values[key] = all.length > 1 ? all : (all[0] ?? "");
  }
  return values;
}

/** Makes public pages show the saved data on their next request. */
function refreshPublicPages() {
  updateTag("satellites");
  updateTag("transponders");
}

export async function loginAction(_state: FormState, form: FormData): Promise<FormState> {
  const result = await login(getDb(), String(form.get("username") ?? ""), String(form.get("password") ?? ""));
  if (!result.ok) {
    return answer({ error: text.login[result.reason], values: { username: String(form.get("username") ?? "") } });
  }
  await setSessionCookie(result.token);
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  const token = await readToken();
  if (token) await logout(getDb(), token);
  await clearSessionCookie();
  redirect("/admin/login");
}

export async function changePasswordAction(_state: FormState, form: FormData): Promise<FormState> {
  // Not requireAdmin(): this is the one action open to an admin who still has the default password.
  const session = await getSession();
  if (!session) redirect("/admin/login");
  const next = String(form.get("next") ?? "");
  if (next !== form.get("repeat")) return answer({ error: text.password.mismatch });
  const result = await changePassword(getDb(), session, String(form.get("current") ?? ""), next);
  if (!result.ok) return answer({ error: text.password[result.reason] });
  await setSessionCookie(result.token);
  redirect("/admin");
}

export async function saveSatelliteAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const values = typedValues(form);
  const fields = satelliteFields.safeParse({ ...Object.fromEntries(form), bands: form.getAll("bands") });
  const slug = slugSchema.safeParse(form.get("slug"));
  if (!fields.success || !slug.success) {
    const invalid = [...(slug.success ? [] : ["slug"]), ...(fields.success ? [] : invalidFields(fields.error))];
    return answer({ error: text.common.invalid(invalid), invalid, values });
  }

  if (form.get("mode") === "create") {
    const created = await createSatellite(getDb(), userId, slug.data, fields.data);
    if (created === "exists") return answer({ error: text.satellites.exists, invalid: ["slug"], values });
    if (created === "noradTaken") return answer({ error: text.satellites.noradTaken, invalid: ["noradId"], values });
    refreshPublicPages();
    redirect(`/admin/satellites/${slug.data}?saved=1`);
  }

  const unlock = form.getAll("unlock").map(String);
  const result = await updateSatellite(getDb(), userId, slug.data, fields.data, unlock);
  if (result === "missing") return answer({ error: text.common.missing, values });
  if (result === "noradTaken") return answer({ error: text.satellites.noradTaken, invalid: ["noradId"], values });
  if (result === "saved") refreshPublicPages();
  return answer({ ok: result === "saved" ? text.common.saved : text.common.nothingChanged });
}

export async function saveCoverageAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const values = typedValues(form);
  const fields = coverageFields.safeParse({ ...Object.fromEntries(form), regions: form.getAll("regions") });
  const id = slugSchema.safeParse(form.get("id"));
  if (!fields.success || !id.success) {
    const invalid = [...(id.success ? [] : ["id"]), ...(fields.success ? [] : invalidFields(fields.error))];
    return answer({ error: text.common.invalid(invalid), invalid, values });
  }

  if (form.get("mode") === "create") {
    const created = await createCoverage(getDb(), userId, id.data, fields.data);
    if (created === "exists") return answer({ error: text.coverage.exists, invalid: ["id"], values });
    refreshPublicPages();
    redirect(`/admin/coverage/${id.data}?saved=1`);
  }

  const result = await updateCoverage(getDb(), userId, id.data, fields.data, form.getAll("unlock").map(String));
  if (result === "missing") return answer({ error: text.common.missing, values });
  if (result === "saved") refreshPublicPages();
  return answer({ ok: result === "saved" ? text.common.saved : text.common.nothingChanged });
}

export async function saveContentAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const db = getDb();
  const values = typedValues(form);
  const slug = String(form.get("slug") ?? "");
  const fields = contentFields.safeParse(Object.fromEntries(form));
  if (!fields.success) {
    const invalid = invalidFields(fields.error);
    return answer({ error: text.common.invalid(invalid), invalid, values });
  }
  if (!(await findSubject(db, slug))) return answer({ error: text.common.missing, values });

  const upload = form.get("upload");
  const isNew = upload instanceof File && upload.size > 0;
  const keeps = !isNew && form.get("removePhoto") !== "on" && (await getContent(db, slug))?.photo;
  if ((isNew || keeps) && !(fields.data.photoCredit && fields.data.photoLicence)) {
    return answer({ error: text.content.needsCredit, invalid: ["photoCredit", "photoLicence"], values });
  }
  let photo: string | null | undefined = form.get("removePhoto") === "on" ? null : undefined;
  if (isNew) {
    photo = await savePhoto(db, new Uint8Array(await upload.arrayBuffer()));
    if (!photo) return answer({ error: text.content.badPhoto, invalid: ["upload"], values });
  }
  const result = await saveContent(db, userId, slug, fields.data, photo);
  if (result === "saved") refreshPublicPages();
  revalidatePath(`/admin/encyclopedia/${slug}`);
  return answer({ ok: result === "saved" ? text.common.saved : text.common.nothingChanged });
}

export async function saveTransponderAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const db = getDb();
  const values = typedValues(form);
  const id = String(form.get("id") ?? "") || null;
  const fields = transponderFields.safeParse(Object.fromEntries(form));
  if (!fields.success) {
    const invalid = invalidFields(fields.error);
    return answer({ error: text.common.invalid(invalid), invalid, values });
  }
  const channels = channelList.safeParse(parseJson(form.get("channels")));
  if (!channels.success) return answer({ error: text.transponders.channelsInvalid, values });

  if (form.get("confirmed") !== "yes" && fields.data.status !== "archived") {
    const similar = await findNearDuplicates(db, fields.data, id ?? undefined);
    if (similar.length > 0) {
      const duplicates = similar.map((t) => `${t.frequencyMHz} ${t.polarization} ${t.symbolRateKs} ${t.beam ?? ""}`);
      return answer({ duplicates, values });
    }
  }

  const result = await saveTransponder(db, userId, id, fields.data, channels.data);
  if (!result.ok) {
    return answer({ error: result.reason === "satellite" ? text.common.noSatellite : text.common.missing, values });
  }
  if (result.changed) refreshPublicPages();
  if (!id) redirect(`/admin/transponders/${result.id}?saved=1`);
  return answer({ ok: result.changed ? text.common.saved : text.common.nothingChanged });
}

function parseJson(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(value));
  } catch {
    return undefined;
  }
}

const BULK_FIELDS = ["status", "satelliteSlug", "beam", "sourceName", "sourceUrl", "verifiedAt"] as const;

export async function bulkAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const everything = form.get("allMatching") === "yes";
  const ids = form.getAll("ids").map(String);
  if (!everything && ids.length === 0) return answer({ error: text.transponders.noneSelected });
  const selection: Selection = everything
    ? { filter: parseFilter(Object.fromEntries(new URLSearchParams(String(form.get("filter") ?? "")))) }
    : { ids };

  let patch: BulkPatch;
  const operation = form.get("operation");
  if (operation === "publish") patch = { status: "published" };
  else if (operation === "archive") patch = { status: "archived" };
  else {
    const chosen = BULK_FIELDS.filter((field) => form.get(`set-${field}`) === "yes");
    if (chosen.length === 0) return answer({ error: text.transponders.bulkNothing });
    const shape = transponderFields.pick({
      status: true,
      satelliteSlug: true,
      beam: true,
      sourceName: true,
      sourceUrl: true,
      verifiedAt: true,
    });
    const parsed = shape
      .partial()
      .safeParse(Object.fromEntries(chosen.map((field) => [field, form.get(`value-${field}`)])));
    if (!parsed.success) return answer({ error: text.common.invalid(invalidFields(parsed.error)) });
    patch = Object.fromEntries(chosen.map((field) => [field, parsed.data[field]])) as BulkPatch;
  }

  const result = await patchTransponders(getDb(), userId, selection, patch);
  if (!result.ok) return answer({ error: text.common.noSatellite });
  if (result.count > 0) refreshPublicPages();
  return answer({ ok: text.transponders.bulkDone(result.count) });
}

export async function revertAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const batchId = String(form.get("batchId") ?? "");
  const entryId = form.get("entryId");
  const where = and(eq(auditLog.batchId, batchId), entryId ? eq(auditLog.id, String(entryId)) : undefined)!;
  const { reverted, skipped } = await revertEntries(getDb(), userId, where);
  if (reverted > 0) refreshPublicPages();
  const parts = [
    ...(reverted > 0 ? [text.history.reverted(reverted)] : []),
    ...(skipped > 0 ? [text.history.skipped(skipped)] : []),
  ];
  return answer(reverted > 0 ? { ok: parts.join(" ") } : { error: parts.join(" ") || text.common.missing });
}

export type ImportState =
  | { step: "choose"; error?: string; done?: string }
  | { step: "preview"; kind: ImportKind; file: string; plan: ImportPlan; error?: string };

const IMPORT_KINDS: ImportKind[] = ["satellites", "transponders", "coverage"];
const MAX_FILE_CHARACTERS = 2 * 1024 * 1024;

const importError = (result: PlanResult & { ok: false }): string => {
  if (result.reason === "columns") return text.import.columns(result.missing);
  return result.reason === "empty" ? text.import.emptyFile : text.import.unreadable;
};

export async function importAction(_state: ImportState, form: FormData): Promise<ImportState> {
  const { userId } = await requireAdmin();
  const db = getDb();
  const kind = IMPORT_KINDS.find((known) => known === form.get("kind")) ?? "transponders";
  const upload = form.get("file");
  const file = upload instanceof File ? await upload.text() : String(upload ?? "");
  if (!file || file.length > MAX_FILE_CHARACTERS) return { step: "choose", error: text.import.noFile };

  const digest = form.get("digest");
  if (typeof digest !== "string") {
    const result = await planImport(db, kind, file);
    return result.ok
      ? { step: "preview", kind, file, plan: result.plan }
      : { step: "choose", error: importError(result) };
  }

  const skipped = String(form.get("skip") ?? "").split(",").filter(Boolean).map(Number);
  const saved = await runImport(db, userId, kind, file, digest, skipped);
  if (saved.ok) {
    if (saved.count > 0) refreshPublicPages();
    return { step: "choose", done: text.import.done(saved.count) };
  }
  return saved.result.ok
    ? { step: "preview", kind, file, plan: saved.result.plan, error: text.import.stale }
    : { step: "choose", error: importError(saved.result) };
}

export async function deleteSatelliteAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const result = await deleteSatellite(getDb(), userId, String(form.get("slug") ?? ""));
  if (result !== "deleted") return answer({ error: result === "inUse" ? text.satellites.inUse : text.common.missing });
  refreshPublicPages();
  redirect("/admin/satellites");
}

const syncAnswer = (result: SyncResult): FormState =>
  result.ok ? answer({ ok: text.sync.done }) : answer({ error: syncError(result) });

function syncError(result: SyncResult & { ok: false }): string {
  const [problem = "", ...detail] = result.error.split(":");
  const message = text.sync.errors[problem as keyof typeof text.sync.errors];
  return typeof message === "function" ? message(detail.join(":")) : (message ?? text.common.error);
}

export async function syncAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const source = SYNC_SOURCES.find((known) => known === form.get("source"));
  if (!source) return answer({ error: text.common.error });
  const result = await runSync(getDb(), userId, source);
  if (result.ok) refreshPublicPages();
  revalidatePath("/admin/sync");
  return syncAnswer(result);
}

/** Reads every source that may be asked now. One that fails does not stop the others. */
export async function syncAllAction(): Promise<FormState> {
  const { userId } = await requireAdmin();
  const failed: string[] = [];
  for (const source of SYNC_SOURCES) {
    const result: SyncResult = await runSync(getDb(), userId, source);
    if (!result.ok && result.error !== "tooSoon") failed.push(`${text.sync.sources[source].name}: ${syncError(result)}`);
  }
  refreshPublicPages();
  revalidatePath("/admin/sync");
  return failed.length > 0 ? answer({ error: failed.join(" ") }) : answer({ ok: text.sync.done });
}

/** The same sync from files that an admin downloaded. Their content, not their name, tells what they are. */
export async function syncUploadAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const uploads = form.getAll("files").filter((file) => file instanceof File && file.size > 0) as File[];
  const texts = await Promise.all(uploads.map((file) => file.text()));
  const gcat = Object.fromEntries(texts.flatMap((file) => {
    const kind = gcatFileKind(file);
    return kind ? [[kind, file]] : [];
  })) as Partial<GcatFiles>;

  let result: SyncResult;
  if (gcat.active && gcat.geotab && gcat.orgs) result = await runSync(getDb(), userId, "gcat", gcat as GcatFiles);
  else if (texts.length === 1 && Object.keys(gcat).length === 0) {
    result = await runSync(getDb(), userId, isLinesFile(texts[0]!) ? "active" : isVisualFile(texts[0]!) ? "visual" : "celestrak", texts[0]);
  } else return answer({ error: text.sync.errors.files });
  if (result.ok) refreshPublicPages();
  revalidatePath("/admin/sync");
  return syncAnswer(result);
}

export async function reviewAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const answerGiven = String(form.get("decision") ?? "");
  let decision: Decision;
  if (answerGiven.startsWith("same:")) decision = { type: "same", slug: answerGiven.slice(5) };
  else if (answerGiven === "new" || answerGiven === "retired" || answerGiven === "dismiss") decision = { type: answerGiven };
  else return answer({ error: text.common.error });
  const result = await decide(getDb(), userId, String(form.get("id") ?? ""), decision);
  if (result === "stale") return answer({ error: text.sync.stale });
  refreshPublicPages();
  revalidatePath("/admin/sync");
  return answer({ ok: text.sync.decided });
}

export async function clearAction(_state: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireAdmin();
  const scope = form.get("scope");
  if (scope !== "transponders" && scope !== "everything") return answer({ error: text.clear.noScope });
  const typed = String(form.get("confirm") ?? "").trim().replace(/\s+/g, " ").replace(/ك/g, "ک");
  if (typed !== text.clear.word) return answer({ error: text.clear.wrongWord, invalid: ["confirm"], values: { scope } });
  const count = await clearData(getDb(), userId, scope satisfies ClearScope);
  refreshPublicPages();
  revalidatePath("/admin/clear");
  return answer({ ok: count > 0 ? text.clear.done(count) : text.clear.empty });
}
