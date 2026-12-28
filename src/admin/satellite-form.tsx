"use client";

import { useActionState } from "react";
import { BANDS, CONFIDENCES, PURPOSES, SATELLITE_STATUSES } from "@/db/options";
import type { Satellite } from "@/server/changes";
import { deleteSatelliteAction, saveSatelliteAction } from "./actions";
import { fieldName, text } from "./text";
import { Button, Notice, Select, TextArea, TextField } from "./ui";

export function SatelliteForm({ satellite, saved }: { satellite: Satellite | null; saved?: boolean }) {
  const [state, action, pending] = useActionState(saveSatelliteAction, null);
  const typed = state?.values;
  const field = (name: keyof Satellite, fallback = "") => ({
    name,
    defaultValue: (typed ? typed[name] : (satellite?.[name] ?? fallback)?.toString()) as string | undefined,
    invalid: state?.invalid?.includes(name),
  });
  const bands = typed ? [typed.bands ?? []].flat() : (satellite?.bands ?? []);

  return (
    <form action={action} key={state?.id} className="grid gap-6">
      <input type="hidden" name="mode" value={satellite ? "update" : "create"} />
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state?.ok || (saved && !state) ? <Notice kind="ok">{state?.ok ?? text.common.saved}</Notice> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField {...field("slug")} ltr required readOnly={Boolean(satellite)} hint={text.satellites.slugHint} />
        <TextField {...field("nameEn")} ltr required />
        <TextField {...field("nameFa")} />
        <TextField {...field("orbitalPosition")} ltr required inputMode="text" hint={text.satellites.positionHint} />
        <TextField {...field("operator")} ltr required />
        <TextField {...field("launchDate")} ltr hint={text.satellites.dateHint} />
        <TextField {...field("noradId")} ltr inputMode="numeric" />
        <TextField {...field("cosparId")} ltr hint={text.satellites.cosparHint} />
        <Select {...field("purpose")} options={PURPOSES} blank={text.common.none} />
        <TextField {...field("manufacturer")} ltr />
        <TextField {...field("launchMassKg")} ltr inputMode="decimal" />
        <TextField {...field("country")} ltr hint={text.satellites.countryHint} />
        <TextField {...field("polSkewOffsetDeg")} ltr />
        <Select {...field("status", "unknown")} options={SATELLITE_STATUSES} />
        <Select {...field("confidence", "secondary")} options={CONFIDENCES} />
        <TextField {...field("sourceName")} required />
        <TextField {...field("sourceUrl")} ltr type="url" />
        <TextField {...field("verifiedAt")} ltr type="date" />
        <fieldset>
          <legend className="mb-1 text-sm text-muted">{fieldName("bands")}</legend>
          <div className="flex gap-4 py-2">
            {BANDS.map((band) => (
              <label key={band} className="flex items-center gap-2">
                <input type="checkbox" name="bands" value={band} defaultChecked={bands.includes(band)} />
                {band}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <TextArea {...field("descriptionFa")} />
        <TextArea {...field("descriptionEn")} dir="ltr" />
        <TextArea {...field("note")} dir="auto" />
      </div>

      {satellite && satellite.lockedFields.length > 0 ? (
        <fieldset className="border border-line p-4">
          <legend className="px-2">{text.satellites.locked}</legend>
          <p className="text-sm text-muted">{text.satellites.lockedHint}</p>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            {satellite.lockedFields.map((name) => (
              <label key={name} className="flex items-center gap-2">
                <input type="checkbox" name="unlock" value={name} />
                {fieldName(name)}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div>
        <Button kind="primary" disabled={pending}>
          {text.common.save}
        </Button>
      </div>
    </form>
  );
}

export function DeleteSatelliteForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState(deleteSatelliteAction, null);
  return (
    <form action={action} className="mt-10 border-t border-line pt-6">
      <input type="hidden" name="slug" value={slug} />
      <p className="mb-3 text-sm text-muted">{text.satellites.deleteHint}</p>
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      <Button disabled={pending}>{text.satellites.delete}</Button>
    </form>
  );
}
