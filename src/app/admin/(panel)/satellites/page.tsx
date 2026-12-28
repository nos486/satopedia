import Link from "next/link";
import type { SearchParams } from "@/admin/pagination";
import { fieldName, optionName, text } from "@/admin/text";
import { Button, buttonClass, Empty, Ltr, PageTitle, Table, TextField } from "@/admin/ui";
import { getDb } from "@/db";
import { listSatellites } from "@/server/satellites";
import { requireAdmin } from "@/server/session";

export default async function SatellitesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const { q } = await searchParams;
  const search = typeof q === "string" ? q : "";
  const satellites = await listSatellites(getDb(), search);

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
      <form className="mb-4 flex max-w-md items-end gap-3">
        <div className="grow">
          <TextField name="q" label={text.satellites.searchHint} defaultValue={search} dir="auto" />
        </div>
        <Button>{text.common.search}</Button>
      </form>
      <p className="mb-3 text-muted">{text.common.results(satellites.length)}</p>
      {satellites.length === 0 ? (
        <Empty />
      ) : (
        <Table
          head={[...["orbitalPosition", "nameEn", "nameFa", "operator", "purpose", "bands", "status", "confidence"].map(fieldName), ""]}
        >
          {satellites.map((s) => (
            <tr key={s.slug}>
              <td>
                <Ltr>{s.orbitalPosition}</Ltr>
              </td>
              <td>
                <Ltr>{s.nameEn}</Ltr>
              </td>
              <td>{s.nameFa}</td>
              <td>
                <Ltr>{s.operator}</Ltr>
              </td>
              <td>{s.purpose ? optionName(s.purpose) : null}</td>
              <td>
                <Ltr>{s.bands.join(", ")}</Ltr>
              </td>
              <td>{optionName(s.status)}</td>
              <td>{optionName(s.confidence)}</td>
              <td>
                <Link href={`/admin/satellites/${s.slug}`} className="text-signal underline underline-offset-4">
                  {text.common.edit}
                </Link>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
