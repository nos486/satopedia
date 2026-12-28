"use client";

import { useActionState, useState } from "react";
import type { PlannedRow } from "@/server/csv";
import { importAction, type ImportState } from "./actions";
import { displayValue, fieldName, text } from "./text";
import { Button, Ltr, Notice, Select, Table } from "./ui";

const KINDS = [
  { value: "transponders", label: text.nav.transponders },
  { value: "satellites", label: text.nav.satellites },
  { value: "coverage", label: text.nav.coverage },
];
const SHOWN_ROWS = 100;

export function ImportForm() {
  const [state, action, pending] = useActionState(importAction, { step: "choose" });

  if (state.step === "preview") {
    return <Preview key={state.plan.digest} state={state} action={action} pending={pending} />;
  }
  return (
    <form action={action} className="grid max-w-xl gap-4">
      {state.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state.done ? <Notice kind="ok">{state.done}</Notice> : null}
      <p className="text-muted">{text.import.rules}</p>
      <Select name="kind" label={text.import.kind} options={KINDS} />
      <label className="block">
        <span className="mb-1 block text-sm text-muted">{text.import.file}</span>
        <input type="file" name="file" accept=".csv,text/csv" required className="block w-full border border-line p-3" />
      </label>
      <div>
        <Button kind="primary" disabled={pending}>
          {text.import.preview}
        </Button>
      </div>
    </form>
  );
}

function Preview({
  state,
  action,
  pending,
}: {
  state: ImportState & { step: "preview" };
  action: (form: FormData) => void;
  pending: boolean;
}) {
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const { rows, ignoredColumns, digest } = state.plan;
  const of = (kind: PlannedRow["kind"]) => rows.filter((row) => row.kind === kind);
  const toSave = [...of("new"), ...of("changed")];
  const count = toSave.length - skipped.size;

  const toggle = (line: number) => {
    const next = new Set(skipped);
    if (!next.delete(line)) next.add(line);
    setSkipped(next);
  };
  // Rows that need a decision come first, so the row limit never hides them.
  const newRows = of("new").sort((a, b) => Number(b.similar.length > 0) - Number(a.similar.length > 0));
  const similarCount = newRows.filter((row) => row.similar.length > 0).length;

  return (
    <form action={action} className="grid gap-6">
      <input type="hidden" name="kind" value={state.kind} />
      <textarea name="file" defaultValue={state.file} hidden readOnly />
      <input type="hidden" name="digest" value={digest} />
      <input type="hidden" name="skip" value={[...skipped].join(",")} />
      {state.error ? <Notice kind="error">{state.error}</Notice> : null}
      {ignoredColumns.length > 0 ? <Notice kind="warning">{text.import.ignored(ignoredColumns)}</Notice> : null}

      <dl className="flex flex-wrap gap-8">
        {(["new", "changed", "same", "bad"] as const).map((kind) => (
          <div key={kind}>
            <dt className="text-sm text-muted">{text.import.kinds[kind]}</dt>
            <dd className="text-2xl font-bold">{of(kind).length}</dd>
          </div>
        ))}
      </dl>

      <PlanTable title={text.import.kinds.bad} rows={of("bad")} limit={SHOWN_ROWS} />
      <PlanTable title={text.import.kinds.changed} rows={of("changed")} limit={Infinity} skipped={skipped} onToggle={toggle} />
      <PlanTable
        title={text.import.kinds.new}
        rows={newRows}
        limit={Math.max(SHOWN_ROWS, similarCount)}
        skipped={skipped}
        onToggle={toggle}
      />

      {toSave.length === 0 ? <Notice kind="warning">{text.import.nothing}</Notice> : null}
      <div className="flex gap-3">
        <Button kind="primary" disabled={pending || count === 0}>
          {text.import.confirm(count)}
        </Button>
        <Button type="button" onClick={() => window.location.reload()}>
          {text.import.cancel}
        </Button>
      </div>
    </form>
  );
}

function PlanTable({
  title,
  rows,
  limit,
  skipped,
  onToggle,
}: {
  title: string;
  rows: PlannedRow[];
  limit: number;
  skipped?: ReadonlySet<number>;
  onToggle?: (line: number) => void;
}) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <Table head={[...(onToggle ? [text.import.include] : []), text.import.line, text.import.row, text.import.details]}>
        {rows.slice(0, limit).map((row) => (
          <tr key={row.line}>
            {onToggle ? (
              <td>
                <input
                  type="checkbox"
                  aria-label={`${text.import.include} ${row.label}`}
                  checked={!skipped?.has(row.line)}
                  onChange={() => onToggle(row.line)}
                />
              </td>
            ) : null}
            <td>{row.line}</td>
            <td>
              <Ltr>{row.label}</Ltr>
            </td>
            <td>
              <RowDetails row={row} />
            </td>
          </tr>
        ))}
      </Table>
      {rows.length > limit ? <p className="mt-2 text-muted">{text.import.more(rows.length - limit)}</p> : null}
    </section>
  );
}

function RowDetails({ row }: { row: PlannedRow }) {
  return (
    <>
      {row.problem ? <p>{problemText(row.problem)}</p> : null}
      <FieldChanges changes={row.changes} />
      {row.similar.length > 0 ? <p className="text-signal">{text.import.similar(row.similar)}</p> : null}
      {row.lockedFields.length > 0 ? <p>{text.import.lockedFields(row.lockedFields)}</p> : null}
    </>
  );
}

function problemText(problem: NonNullable<PlannedRow["problem"]>): string {
  switch (problem.type) {
    case "invalid":
      return text.import.invalid(problem.fields);
    case "repeated":
      return text.import.repeated(problem.line);
    case "ambiguous":
      return text.import.ambiguous;
    case "unknownSatellite":
      return text.import.unknownSatellite;
    case "noradTaken":
      return text.import.noradTaken(problem.satellite);
  }
}

export function FieldChanges({ changes }: { changes: PlannedRow["changes"] }) {
  return (
    <ul>
      {changes.map(({ field, from, to }) => (
        <li key={field}>
          <span className="text-muted">{fieldName(field)}</span>{" "}
          <del className="opacity-70">
            <bdi>{displayValue(from)}</bdi>
          </del>{" "}
          <ins className="font-bold no-underline">
            <bdi>{displayValue(to)}</bdi>
          </ins>
        </li>
      ))}
    </ul>
  );
}
