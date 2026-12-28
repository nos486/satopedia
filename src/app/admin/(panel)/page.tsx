import { count, eq } from "drizzle-orm";
import Link from "next/link";
import { text } from "@/admin/text";
import { Notice, PageTitle } from "@/admin/ui";
import { getDb } from "@/db";
import { coverage, satellites, syncRuns, transponders } from "@/db/schema";
import { requireAdmin } from "@/server/session";

const downloads = [
  { href: "/api/admin/export/satellites", label: text.home.exportSatellites },
  { href: "/api/admin/export/transponders", label: text.home.exportTransponders },
  { href: "/api/admin/export/coverage", label: text.home.exportCoverage },
  { href: "/api/admin/backup", label: text.home.backup },
];

export default async function AdminHome() {
  await requireAdmin();
  const db = getDb();
  const [satelliteCount, coverageCount, syncCount, statuses] = await Promise.all([
    db.$count(satellites),
    db.$count(coverage),
    db.$count(syncRuns, eq(syncRuns.status, "ok")),
    db.select({ status: transponders.status, count: count() }).from(transponders).groupBy(transponders.status),
  ]);
  const withStatus = (status: string) => statuses.find((row) => row.status === status)?.count ?? 0;
  const numbers = [
    { label: text.home.satellites, value: satelliteCount },
    { label: text.home.coverage, value: coverageCount },
    { label: text.home.published, value: withStatus("published") },
    { label: text.home.drafts, value: withStatus("draft") },
    { label: text.home.archived, value: withStatus("archived") },
  ];

  return (
    <>
      <PageTitle>{text.nav.home}</PageTitle>
      {syncCount === 0 ? (
        <Notice kind="warning">
          {text.home.neverSynced}{" "}
          <Link href="/admin/sync" className="text-signal underline underline-offset-4">
            {text.nav.sync}
          </Link>
        </Notice>
      ) : null}
      <dl className="flex flex-wrap gap-x-12 gap-y-6">
        {numbers.map(({ label, value }) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-muted">{label}</dt>
            <dd className="text-3xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-12 mb-3 text-lg font-bold">{text.home.downloads}</h2>
      <ul className="grid gap-2">
        {downloads.map(({ href, label }) => (
          <li key={href}>
            <a href={href} download className="text-signal underline underline-offset-4">
              {label}
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted">{text.home.backupHint}</p>
    </>
  );
}
