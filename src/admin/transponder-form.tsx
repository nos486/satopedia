"use client";

import { useActionState, useState } from "react";
import { ORIGINS, POLARIZATIONS, QUALITIES, SYSTEMS, TRANSPONDER_STATUSES } from "@/db/options";
import type { Channel, Transponder } from "@/server/changes";
import { saveTransponderAction } from "./actions";
import { fieldName, text } from "./text";
import { Button, Ltr, Notice, Select, TextField } from "./ui";

export type SatelliteOption = { value: string; label: string };

type Props = {
  /** Values to start from: the saved row, or the row being copied. */
  initial: Transponder | null;
  id: string | null;
  satellites: SatelliteOption[];
  saved?: boolean;
};

export function TransponderForm({ initial, id, satellites, saved }: Props) {
  const [state, action, pending] = useActionState(saveTransponderAction, null);
  const [channels, setChannels] = useState<Channel[]>(initial?.channels ?? []);
  const typed = state?.values;
  const field = (name: keyof Transponder, fallback = "") => ({
    name,
    defaultValue: (typed ? typed[name] : (initial?.[name] ?? fallback)?.toString()) as string | undefined,
    invalid: state?.invalid?.includes(name),
  });

  return (
    <form action={action} key={state?.id} className="grid gap-6">
      <input type="hidden" name="id" value={id ?? ""} />
      <input type="hidden" name="channels" value={JSON.stringify(channels)} />
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state?.ok || (saved && !state) ? <Notice kind="ok">{state?.ok ?? text.common.saved}</Notice> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField {...field("orbitalPosition")} ltr required hint={text.satellites.positionHint} />
        <Select {...field("satelliteSlug")} options={satellites} blank={text.common.none} />
        <TextField {...field("frequencyMHz")} ltr required inputMode="decimal" />
        <Select {...field("polarization", "H")} options={POLARIZATIONS} />
        <TextField {...field("symbolRateKs")} ltr required inputMode="numeric" />
        <Select {...field("system", "DVB-S2")} options={SYSTEMS} />
        <TextField {...field("fec")} ltr hint={text.transponders.fecHint} />
        <TextField {...field("modulation")} ltr />
        <TextField {...field("beam")} ltr />
        <Select {...field("status", "draft")} options={TRANSPONDER_STATUSES} />
        <Select {...field("origin", "admin")} options={ORIGINS} />
        <TextField {...field("verifiedAt")} ltr type="date" />
        <TextField {...field("sourceName")} required />
        <TextField {...field("sourceUrl")} ltr type="url" />
      </div>

      <ChannelEditor channels={channels} onChange={setChannels} />

      {state?.duplicates ? (
        <Notice kind="warning">
          <p>{text.transponders.duplicate}</p>
          <ul className="my-2">
            {state.duplicates.map((label) => (
              <li key={label}>
                <Ltr>{label}</Ltr>
              </li>
            ))}
          </ul>
          <Button name="confirmed" value="yes" disabled={pending}>
            {text.transponders.saveAnyway}
          </Button>
        </Notice>
      ) : null}
      <div>
        <Button kind="primary" disabled={pending}>
          {text.common.save}
        </Button>
      </div>
    </form>
  );
}

const ENCRYPTED = [
  { value: "true", label: text.common.yes },
  { value: "false", label: text.common.no },
];

function ChannelEditor({ channels, onChange }: { channels: Channel[]; onChange: (channels: Channel[]) => void }) {
  const update = (index: number, change: Partial<Channel>) =>
    onChange(channels.map((channel, i) => (i === index ? { ...channel, ...change } : channel)));

  // The "$" names keep these inputs apart from the transponder's own fields.
  return (
    <fieldset className="grid gap-4 border border-line p-4">
      <legend className="px-2">{text.transponders.channels}</legend>
      {channels.map((channel, index) => (
        <div key={channel.id} className="grid items-end gap-4 sm:grid-cols-[2fr_1fr_1fr_auto]">
          <TextField
            name="$name"
            label={fieldName("name")}
            dir="auto"
            required
            value={channel.name}
            onChange={(event) => update(index, { name: event.target.value })}
          />
          <Select
            name="$encrypted"
            label={fieldName("encrypted")}
            options={ENCRYPTED}
            blank={text.common.none}
            value={channel.encrypted === null ? "" : String(channel.encrypted)}
            onChange={(event) =>
              update(index, { encrypted: event.target.value === "" ? null : event.target.value === "true" })
            }
          />
          <Select
            name="$quality"
            label={fieldName("quality")}
            options={QUALITIES}
            blank={text.common.none}
            value={channel.quality ?? ""}
            onChange={(event) => update(index, { quality: (event.target.value || null) as Channel["quality"] })}
          />
          <Button type="button" onClick={() => onChange(channels.filter((_, i) => i !== index))}>
            {text.transponders.removeChannel}
          </Button>
        </div>
      ))}
      <div>
        <Button
          type="button"
          onClick={() => onChange([...channels, { id: crypto.randomUUID(), name: "", encrypted: null, quality: null }])}
        >
          {text.transponders.addChannel}
        </Button>
      </div>
    </fieldset>
  );
}
