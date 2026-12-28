import Link from "next/link";
import { keepParams, Pagination, readPage, type SearchParams } from "@/admin/pagination";
import { fieldName, optionName, text } from "@/admin/text";
import { Button, Empty, Ltr, Notice, PageTitle, Table, TextField } from "@/admin/ui";
import { EVERY_PAGE_SIZE, readEverySatellite } from "@/server/public";
import { requireAdmin } from "@/server/session";

const COLUMNS = ["name", "nameFa", "operator", "purpose", "text", "photo"];

export default async function EncyclopediaPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const { q = "" } = keepParams(params, ["q"]);
  const page = readPage(params);
  const found = await readEverySatellite({ q, kind: null, layer: null, country: "" }, page);
  return (
    <>
      <PageTitle>{text.content.title}</PageTitle>
      <p className="mb-4 max-w-3xl text-muted">{text.content.intro}</p>
      <form className="mb-4 flex max-w-md items-end gap-3">
        <div className="grow">
          <TextField name="q" label={text.content.search} defaultValue={q} dir="auto" />
        </div>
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
              <td>{row.purpose ? optionName(row.purpose) : null}</td>
              <td>{row.hasText ? text.common.yes : text.common.no}</td>
              <td>{row.photo ? text.common.yes : text.common.no}</td>
              <td>
                <Link href={`/admin/encyclopedia/${row.slug}`} className="text-signal underline underline-offset-4">
                  {text.common.edit}
                </Link>
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pagination path="/admin/encyclopedia" params={q ? { q } : {}} page={page} total={found?.total ?? 0} pageSize={EVERY_PAGE_SIZE} />
    </>
  );
}
