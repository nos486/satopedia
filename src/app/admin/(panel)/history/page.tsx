import Link from "next/link";
import { FieldChanges } from "@/admin/import-form";
import { LocalTime } from "@/admin/local-time";
import { Pagination, readPage, type SearchParams } from "@/admin/pagination";
import { text } from "@/admin/text";
import { buttonClass, Empty, Ltr, PageTitle } from "@/admin/ui";
import { UndoForm } from "@/admin/undo-form";
import { getDb } from "@/db";
import { changedFields, type AuditEntry } from "@/server/changes";
import { HISTORY_PAGE_SIZE, listBatches, listEntries } from "@/server/history";
import { requireAdmin } from "@/server/session";

const SHOWN_IN_LIST = 3;
const SHOWN_IN_BATCH = 200;

export default async function HistoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  return typeof params.batch === "string" ? <BatchDetails batchId={params.batch} /> : <BatchList page={readPage(params)} />;
}

async function BatchList({ page }: { page: number }) {
  const db = getDb();
  const { batches, total } = await listBatches(db, page);
  const entries = await Promise.all(batches.map(({ batchId }) => listEntries(db, batchId, SHOWN_IN_LIST)));

  return (
    <>
      <PageTitle>{text.history.title}</PageTitle>
      {batches.length === 0 ? <Empty /> : null}
      <ol className="grid gap-4">
        {batches.map((batch, index) => (
          <li key={batch.batchId} className="border border-line p-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-bold">{text.actions[batch.action!]}</h2>
                <p className="flex flex-wrap gap-x-4 text-sm text-muted">
                  <LocalTime iso={batch.at!} />
                  {batch.username ? <Ltr>{batch.username}</Ltr> : <span>{text.history.automatic}</span>}
                  <span>{text.history.rows(batch.count)}</span>
                </p>
              </div>
              <div className="flex gap-3">
                {batch.count > SHOWN_IN_LIST ? (
                  <Link href={`/admin/history?batch=${batch.batchId}`} className={buttonClass.secondary}>
                    {text.history.details}
                  </Link>
                ) : null}
                <UndoForm batchId={batch.batchId} label={batch.count > 1 ? text.history.undoAll : text.history.undo} />
              </div>
            </div>
            <ul className="mt-3 grid gap-3 text-sm">
              {entries[index]!.map((entry) => (
                <li key={entry.id}>
                  <EntrySummary entry={entry} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <Pagination path="/admin/history" params={{}} page={page} total={total} pageSize={HISTORY_PAGE_SIZE} />
    </>
  );
}

async function BatchDetails({ batchId }: { batchId: string }) {
  const entries = await listEntries(getDb(), batchId, SHOWN_IN_BATCH);
  return (
    <>
      <PageTitle
        action={
          <Link href="/admin/history" className={buttonClass.secondary}>
            {text.history.back}
          </Link>
        }
      >
        {text.history.title}
      </PageTitle>
      {entries.length === 0 ? <Empty /> : <UndoForm batchId={batchId} label={text.history.undoAll} />}
      {entries.length === SHOWN_IN_BATCH ? <p className="mt-3 text-muted">{text.history.firstRows(SHOWN_IN_BATCH)}</p> : null}
      <ul className="mt-4 divide-y divide-line border-y border-line text-sm">
        {entries.map((entry) => (
          <li key={entry.id} className="flex flex-wrap items-start justify-between gap-4 py-3">
            <EntrySummary entry={entry} />
            <UndoForm batchId={batchId} entryId={entry.id} label={text.history.undo} />
          </li>
        ))}
      </ul>
    </>
  );
}

type Named = { nameEn?: string; areaEn?: string; positions?: number[]; orbitalPosition: number; frequencyMHz?: number; polarization?: string; symbolRateKs?: number };

function EntrySummary({ entry }: { entry: AuditEntry }) {
  const before = entry.before as Record<string, unknown> | null;
  const after = entry.after as Record<string, unknown> | null;
  const row = (after ?? before) as Named;
  const name = row.areaEn
    ? `${row.positions?.join(", ")}° ${row.areaEn}`
    : row.nameEn ?? `${row.orbitalPosition}° ${row.frequencyMHz} ${row.polarization} ${row.symbolRateKs}`;
  const changes =
    before && after
      ? changedFields(before, after)
          .filter((field) => field !== "lockedFields")
          .map((field) => ({ field, from: before[field], to: after[field] }))
      : [];
  return (
    <div>
      <p>
        <Ltr>{name}</Ltr> {before ? (after ? null : text.history.deleted) : text.history.created}
      </p>
      <FieldChanges changes={changes} />
    </div>
  );
}
