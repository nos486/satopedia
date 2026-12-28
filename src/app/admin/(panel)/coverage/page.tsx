import Link from "next/link";
import { fieldName, text } from "@/admin/text";
import { buttonClass, Empty, Ltr, PageTitle, Table } from "@/admin/ui";
import { getDb } from "@/db";
import { listCoverage } from "@/server/coverage";
import { requireAdmin } from "@/server/session";

const COLUMNS = ["positions", "areaFa", "countries", "tvChannels", "homesMillions", "networks", "sourceName", "asOf", "visible"];

export default async function CoveragePage() {
  await requireAdmin();
  const rows = await listCoverage(getDb());
  return (
    <>
      <PageTitle
        action={
          <Link href="/admin/coverage/new" className={buttonClass.primary}>
            {text.coverage.add}
          </Link>
        }
      >
        {text.coverage.title}
      </PageTitle>
      <p className="mb-4 max-w-3xl text-muted">{text.coverage.intro}</p>
      {rows.length === 0 ? (
        <Empty />
      ) : (
        <Table head={[...COLUMNS.map(fieldName), ""]}>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <Ltr>{row.positions.join(", ")}</Ltr>
              </td>
              <td>{row.areaFa ?? <Ltr>{row.areaEn}</Ltr>}</td>
              <td>
                <Ltr>{row.countries.join(", ")}</Ltr>
              </td>
              <td>{row.tvChannels}</td>
              <td>{row.homesMillions}</td>
              <td>{row.networks.length || null}</td>
              <td>
                <bdi>{row.sourceName}</bdi>
              </td>
              <td>
                <Ltr>{row.asOf}</Ltr>
              </td>
              <td>{row.visible ? text.common.yes : text.common.no}</td>
              <td>
                <Link href={`/admin/coverage/${row.id}`} className="text-signal underline underline-offset-4">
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
