"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { TRANSPONDER_STATUSES } from "@/db/options";
import { bandOf } from "@/lib/band";
import type { Transponder } from "@/server/changes";
import { bulkAction } from "./actions";
import { fieldName, optionName, text } from "./text";
import type { SatelliteOption } from "./transponder-form";
import { Button, Ltr, Notice, Select, Table, TextField } from "./ui";

type Row = Omit<Transponder, "channels">;

export function TransponderTable({
  rows,
  total,
  filter,
  satellites,
}: {
  rows: Row[];
  total: number;
  /** The current filter as a query string, for "select every result". */
  filter: string;
  satellites: SatelliteOption[];
}) {
  const [state, action, pending] = useActionState(bulkAction, null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [everything, setEverything] = useState(false);
  // Rows that left the page, for example after being approved, are no longer selected.
  const ids = rows.map((row) => row.id).filter((id) => selected.has(id));
  const wholePage = rows.length > 0 && ids.length === rows.length;

  const toggle = (id: string) => {
    const next = new Set(ids);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
    setEverything(false);
  };

  return (
    <form action={action}>
      <input type="hidden" name="filter" value={filter} />
      {everything ? <input type="hidden" name="allMatching" value="yes" /> : null}
      {ids.map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state?.ok ? <Notice kind="ok">{state.ok}</Notice> : null}

      <div className="my-4 flex flex-wrap items-center gap-3">
        <span className="text-muted">{text.transponders.selected(everything ? total : ids.length)}</span>
        {wholePage && total > rows.length && !everything ? (
          <Button type="button" onClick={() => setEverything(true)}>
            {text.transponders.selectAll(total)}
          </Button>
        ) : null}
        <Button kind="primary" name="operation" value="publish" disabled={pending}>
          {text.transponders.approve}
        </Button>
        <Button name="operation" value="archive" disabled={pending}>
          {text.transponders.archive}
        </Button>
      </div>

      <details className="mb-4 border border-line p-4">
        <summary className="cursor-pointer">{text.transponders.bulkEdit}</summary>
        <p className="my-3 text-sm text-muted">{text.transponders.bulkHint}</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <BulkField name="status">
            <Select name="value-status" label={fieldName("status")} options={TRANSPONDER_STATUSES} />
          </BulkField>
          <BulkField name="satelliteSlug">
            <Select
              name="value-satelliteSlug"
              label={fieldName("satelliteSlug")}
              options={satellites}
              blank={text.common.none}
            />
          </BulkField>
          <BulkField name="beam">
            <TextField name="value-beam" label={fieldName("beam")} ltr />
          </BulkField>
          <BulkField name="sourceName">
            <TextField name="value-sourceName" label={fieldName("sourceName")} />
          </BulkField>
          <BulkField name="sourceUrl">
            <TextField name="value-sourceUrl" label={fieldName("sourceUrl")} ltr type="url" />
          </BulkField>
          <BulkField name="verifiedAt">
            <TextField name="value-verifiedAt" label={fieldName("verifiedAt")} ltr type="date" />
          </BulkField>
        </div>
        <div className="mt-4">
          <Button name="operation" value="edit" disabled={pending}>
            {text.transponders.bulkApply}
          </Button>
        </div>
      </details>

      <Table
        head={[
          <input
            key="all"
            type="checkbox"
            aria-label={text.transponders.selectPage}
            checked={wholePage}
            onChange={() => {
              setSelected(new Set(wholePage ? [] : rows.map((row) => row.id)));
              setEverything(false);
            }}
          />,
          ...["orbitalPosition", "frequencyMHz", "polarization", "symbolRateKs", "system", "fec", "band", "satelliteSlug", "origin", "status", "verifiedAt"].map(fieldName),
          "",
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id}>
            <td>
              <input
                type="checkbox"
                aria-label={`${text.transponders.select} ${row.frequencyMHz} ${row.polarization}`}
                checked={everything || selected.has(row.id)}
                onChange={() => toggle(row.id)}
              />
            </td>
            <td>
              <Ltr>{row.orbitalPosition}</Ltr>
            </td>
            <td>{row.frequencyMHz}</td>
            <td>{row.polarization}</td>
            <td>{row.symbolRateKs}</td>
            <td>
              <Ltr>{row.system}</Ltr>
            </td>
            <td>
              <Ltr>{row.fec}</Ltr>
            </td>
            <td>{bandOf(row.frequencyMHz)}</td>
            <td>
              <Ltr>{row.satelliteSlug}</Ltr>
            </td>
            <td>{optionName(row.origin)}</td>
            <td>{optionName(row.status)}</td>
            <td className="whitespace-nowrap">
              <Ltr>{row.verifiedAt}</Ltr>
            </td>
            <td className="whitespace-nowrap">
              <Link href={`/admin/transponders/${row.id}`} className="text-signal underline underline-offset-4">
                {text.common.edit}
              </Link>{" "}
              <Link
                href={`/admin/transponders/new?copy=${row.id}`}
                className="ms-3 text-signal underline underline-offset-4"
              >
                {text.transponders.copy}
              </Link>
            </td>
          </tr>
        ))}
      </Table>
    </form>
  );
}

function BulkField({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <input type="checkbox" name={`set-${name}`} value="yes" aria-label={fieldName(name)} className="mt-9" />
      <div className="grow">{children}</div>
    </div>
  );
}
