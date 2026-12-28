"use client";

import { useActionState } from "react";
import { REGIONS } from "@/db/options";
import { formatNetwork } from "@/lib/coverage";
import type { Coverage } from "@/server/changes";
import { saveCoverageAction } from "./actions";
import { fieldName, optionName, text } from "./text";
import { Button, Notice, TextArea, TextField } from "./ui";
import { UnlockFields } from "./unlock-fields";

function savedText(row: Coverage | null, name: keyof Coverage): string {
  if (!row) return "";
  if (name === "networks") return row.networks.map(formatNetwork).join("\n");
  const value = row[name];
  return Array.isArray(value) ? value.join(name === "platforms" ? "\n" : "; ") : (value?.toString() ?? "");
}

export function CoverageForm({ row, saved }: { row: Coverage | null; saved?: boolean }) {
  const [state, action, pending] = useActionState(saveCoverageAction, null);
  const typed = state?.values;
  const field = (name: keyof Coverage) => ({
    name,
    defaultValue: typed ? String(typed[name] ?? "") : savedText(row, name),
    invalid: state?.invalid?.includes(name),
  });
  const regions: readonly string[] = typed ? [typed.regions ?? []].flat() : (row?.regions ?? []);

  return (
    <form action={action} key={state?.id} className="grid gap-6">
      <input type="hidden" name="mode" value={row ? "update" : "create"} />
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state?.ok || (saved && !state) ? <Notice kind="ok">{state?.ok ?? text.common.saved}</Notice> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField {...field("id")} ltr required readOnly={Boolean(row)} hint={text.satellites.slugHint} />
        <TextField {...field("positions")} ltr required hint={text.coverage.positionsHint} />
        <TextField {...field("countries")} ltr hint={text.coverage.countriesHint} />
        <TextField {...field("areaFa")} />
        <TextField {...field("areaEn")} ltr required />
        <TextField {...field("tvChannels")} ltr inputMode="numeric" />
        <TextField {...field("hdChannels")} ltr inputMode="numeric" />
        <TextField {...field("radioStations")} ltr inputMode="numeric" />
        <TextField {...field("homesMillions")} ltr inputMode="decimal" />
        <TextField {...field("viewersMillions")} ltr inputMode="decimal" />
        <TextField {...field("sourceName")} required />
        <TextField {...field("sourceUrl")} ltr type="url" />
        <TextField {...field("asOf")} ltr hint={text.satellites.dateHint} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <TextArea {...field("networks")} dir="ltr" rows={8} hint={text.coverage.networksHint} />
        <TextArea {...field("platforms")} dir="ltr" rows={8} hint={text.coverage.platformsHint} />
      </div>
      <fieldset>
        <legend className="mb-1 text-sm text-muted">{fieldName("regions")}</legend>
        <p className="text-xs text-muted">{text.coverage.regionsHint}</p>
        <div className="flex flex-wrap gap-x-6 gap-y-2 py-2">
          {REGIONS.map((region) => (
            <label key={region} className="flex items-center gap-2">
              <input type="checkbox" name="regions" value={region} defaultChecked={regions.includes(region)} />
              {optionName(region)}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="visible" defaultChecked={typed ? typed.visible === "on" : (row?.visible ?? true)} />
        {fieldName("visible")}
      </label>

      <UnlockFields fields={row?.lockedFields ?? []} />
      <div>
        <Button kind="primary" disabled={pending}>
          {text.common.save}
        </Button>
      </div>
    </form>
  );
}
