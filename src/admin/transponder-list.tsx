import { getDb } from "@/db";
import { ORIGINS, POLARIZATIONS, TRANSPONDER_STATUSES } from "@/db/options";
import { listSatellites } from "@/server/satellites";
import { listPositions, listTransponders, PAGE_SIZE, parseFilter } from "@/server/transponders";
import { keepParams, Pagination, readPage, type SearchParams } from "./pagination";
import { fieldName, text } from "./text";
import type { SatelliteOption } from "./transponder-form";
import { TransponderTable } from "./transponder-table";
import { Button, buttonClass, Empty, Select, TextField } from "./ui";

export async function satelliteOptions(): Promise<SatelliteOption[]> {
  const satellites = await listSatellites(getDb());
  return satellites.map((s) => ({ value: s.slug, label: `${s.orbitalPosition}° ${s.nameEn}` }));
}

/** The filtered, paged list. With `fixedStatus` it shows only that status, as the drafts page does. */
export async function TransponderList({
  path,
  params,
  fixedStatus,
}: {
  path: string;
  params: SearchParams;
  fixedStatus?: "draft";
}) {
  const names = ["position", "polarization", "frequency", "origin", "satellite", ...(fixedStatus ? [] : ["status"])];
  const kept = keepParams(params, names);
  const query = fixedStatus ? { ...kept, status: fixedStatus } : kept;
  const page = readPage(params);
  const db = getDb();
  const [{ rows, total }, positions, satellites] = await Promise.all([
    listTransponders(db, parseFilter(query), page),
    listPositions(db),
    satelliteOptions(),
  ]);

  return (
    <>
      <form className="grid items-end gap-4 sm:grid-cols-3 lg:grid-cols-6" key={JSON.stringify(kept)}>
        <Select
          name="position"
          label={fieldName("orbitalPosition")}
          options={positions.map((p) => ({ value: String(p), label: `${p}°` }))}
          blank={text.common.any}
          defaultValue={kept.position}
        />
        <TextField name="frequency" label={fieldName("frequencyMHz")} ltr defaultValue={kept.frequency} />
        <Select
          name="polarization"
          options={POLARIZATIONS}
          blank={text.common.any}
          defaultValue={kept.polarization}
        />
        <Select name="origin" options={ORIGINS} blank={text.common.any} defaultValue={kept.origin} />
        {fixedStatus ? null : (
          <Select name="status" options={TRANSPONDER_STATUSES} blank={text.common.any} defaultValue={kept.status} />
        )}
        <div className="flex flex-wrap gap-2">
          <Button>{text.common.filter}</Button>
          {Object.keys(kept).length > 0 ? (
            <a href={path} className={buttonClass.secondary}>
              {text.common.clear}
            </a>
          ) : null}
        </div>
      </form>
      <p className="mt-4 text-muted">{text.common.results(total)}</p>
      <TransponderTable
        key={`${JSON.stringify(query)}${page}`}
        rows={rows}
        total={total}
        filter={new URLSearchParams(query).toString()}
        satellites={satellites}
      />
      {rows.length === 0 ? <Empty /> : null}
      <Pagination path={path} params={kept} page={page} total={total} pageSize={PAGE_SIZE} />
    </>
  );
}
