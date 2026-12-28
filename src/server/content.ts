import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { content, photos, satellites, spacecraft } from "@/db/schema";
import { applyChanges, type Content } from "./changes";
import type { ContentFields } from "./validation";

/** What the admin wrote about one satellite or fleet, which wins over the outside sources. */
export async function getContent(db: Db, slug: string): Promise<Content | null> {
  return (await db.select().from(content).where(eq(content.slug, slug)))[0] ?? null;
}

/** The satellite or fleet behind an address, from either list. */
export async function findSubject(db: Db, slug: string) {
  const [[listed], [other]] = await db.batch([
    db.select({ name: satellites.nameEn, noradId: satellites.noradId }).from(satellites).where(eq(satellites.slug, slug)),
    db.select({ name: spacecraft.name, noradId: spacecraft.noradId }).from(spacecraft).where(eq(spacecraft.slug, slug)),
  ]);
  if (listed) return { ...listed, geostationary: true };
  return other ? { ...other, geostationary: false } : null;
}

const PHOTO_BYTES = 1_500_000; // D1 keeps at most 2 MB in a row

/** The kind of picture, going by its first bytes: a file's name and declared type can be wrong. */
export function pictureType(data: Uint8Array): string | null {
  const starts = (text: string, at = 0) => [...text].every((char, i) => data[at + i] === char.charCodeAt(0));
  if (starts("\xff\xd8\xff")) return "image/jpeg";
  if (starts("\x89PNG\r\n\x1a\n")) return "image/png";
  return starts("RIFF") && starts("WEBP", 8) ? "image/webp" : null;
}

/** Uploads keep this mark, so that clearing copies of outside pictures leaves them alone. */
export const UPLOAD_PREFIX = "upload-";

export async function savePhoto(db: Db, data: Uint8Array): Promise<string | null> {
  const type = pictureType(data);
  if (!type || data.length > PHOTO_BYTES) return null;
  const name = `${UPLOAD_PREFIX}${randomUUID()}`;
  await db.insert(photos).values({ name, type, data: Buffer.from(data) });
  return name;
}

/** Saves an admin's edit. `photo` is a new upload, null to remove the last one, or undefined to keep it. */
export async function saveContent(
  db: Db,
  userId: string,
  slug: string,
  fields: ContentFields,
  photo?: string | null,
): Promise<"saved" | "unchanged"> {
  const before = await getContent(db, slug);
  const after: Content = { slug, ...fields, photo: photo === undefined ? (before?.photo ?? null) : photo };
  const isEmpty = Object.entries(after).every(([key, value]) => key === "slug" || value === null || value === false);
  if (!before && isEmpty) return "unchanged";
  const { count } = await applyChanges(db, userId, before ? "update" : "create", [
    { entity: "content", before, after: isEmpty ? null : after },
  ]);
  return count > 0 ? "saved" : "unchanged";
}
