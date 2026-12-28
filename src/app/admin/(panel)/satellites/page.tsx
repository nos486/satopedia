import Link from "next/link";
import { keepParams, Pagination, readPage, type SearchParams } from "@/admin/pagination";
import { fieldName, kindOptions, layerOptions, text } from "@/admin/text";
import { Button, buttonClass, Empty, Ltr, Notice, PageTitle, Select, Table, TextField } from "@/admin/ui";
import { KINDS, LAYERS } from "@/lib/kinds";
import { EVERY_PAGE_SIZE, readEverySatellite } from "@/server/public";
import { requireAdmin } from "@/server/session";

const COLUMNS = ["name", "nameFa", "operator", "kind", "layer", "text", "photo"];

/** Every satellite and fleet that the scene can show, with the scene's own filters. */
export default async function SatellitesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const kept = keepParams(params, ["q", "kind", "layer"]);
  const kind = KINDS.find((known) => known === kept.kind) ?? null;
  const layer = LAYERS.find((known) => known === kept.layer) ?? null;
  const page = readPage(params);
  const found = await readEverySatellite({ q: kept.q ?? "", kind, layer, country: "" }, page);
  return (
    <>
      <PageTitle
        action={
          <Link href="/admin/satellites/new" className={buttonClass.primary}>
            {text.satellites.add}
          </Link>
        }
      >
        {text.satellites.title}
      </PageTitle>
      <p className="mb-4 max-w-3xl text-muted">{text.satellites.intro}</p>
      <form className="mb-4 grid max-w-3xl items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
        <TextField name="q" label={text.satellites.searchHint} defaultValue={kept.q} dir="auto" />
        <Select name="kind" options={kindOptions} blank={text.common.any} defaultValue={kind ?? ""} />
        <Select name="layer" options={layerOptions} blank={text.common.any} defaultValue={layer ?? ""} />
        <Button>{text.common.search}</Button>
      </form>
      {found ? <p className="mb-3 text-muted">{text.common.results(found.total)}</p> : <Notice kind="error">{text.common.error}</Notice>}
      {!found || found.rows.length === 0 ? (
        <Empty />
      ) : (
        <Table head={[...COLUMNS.map(fieldName), ""]}>
          {found.rows.map((row) => (
            <tr key={row.slug}>
              <td>
                <Ltr>{row.name}</Ltr>
              </td>
              <td>{row.nameFa}</td>
              <td>
                <Ltr>{row.operator}</Ltr>
              </td>
              <td>{row.kinds.map((one) => kindOptions.find(({ value }) => value === one)?.label).join("، ")}</td>
              <td>{layerOptions.find(({ value }) => value === row.layer)?.label}</td>
              <td>{row.hasText ? text.common.yes : text.common.no}</td>
              <td>{row.photo ? text.common.yes : text.common.no}</td>
              <td>
                <Link href={`/admin/satellites/${row.slug}`} className="text-signal underline underline-offset-4">
                  {text.common.edit}
                </Link>
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pagination path="/admin/satellites" params={kept} page={page} total={found?.total ?? 0} pageSize={EVERY_PAGE_SIZE} />
    </>
  );
}
