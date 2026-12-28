import { earthAngle } from "../../src/server/sync/celestrak";
import type { GcatFiles } from "../../src/server/sync/gcat";

// Invented rows in the real layouts of GCAT release 1.8.9 and of CelesTrak's CSV.
export const ACTIVE_HEADER =
  "#JCAT\tPiece\tName\tLaunchDate\tLState\tOwner\tOwnState\tUNState\tManu\tManuState\tLaunchMass\tDryMass\tClass\tCategory\tTF\tMVR\tPerigee\tApogee\tInc\tGeoLong\tOpOrbit";
export const GEOTAB_HEADER =
  "#JCAT\tPiece\tName\tLDate\tGDate\tODate\tPeriod\tPerigee\tPF\tApogee\tAF\tInc\tIF\tOType\tLongitude\tDriftRate\tTDate\tTF\tFlags";
export const ORGS = [
  "#Code\tUCode\tStateCode\tType\tClass\tTStart\tTStop\tShortName\tName\tLocation\tLongitude\tLatitude\tError\tParent\tShortEName\tEName\tUName",
  "# Updated 2026 Dec 28",
  "INTELU\tINTELU\tUS\tO\tB\t2001\t-\tIntelsat US\tIntelsat\tMcLean\t-\t-\t-\t-\t-\t-\t-",
  "SSL\tSSL\tUS\tPL\tB\t1990\t-\tSSL\tSpace Systems Loral\tPalo Alto\t-\t-\t-\t-\t-\t-\t-",
].join("\n");

type Row = {
  norad: number;
  name: string;
  launch?: string;
  lon?: string;
  orbit?: string;
  category?: string;
  owner?: string;
  drift?: string;
  tdate?: string;
};

const FILLERS = 120;
const fillers: Row[] = Array.from({ length: FILLERS }, (_, i) => ({
  norad: 60001 + i,
  name: `Filler ${i + 1}`,
  launch: `${1990 + Math.floor(i / 12)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i % 12]} 5 0100`,
  lon: `${i + 2.5}W`,
}));

/** GCAT's three files with the given satellites and 120 others. */
export function gcatFiles(rows: Row[]): GcatFiles {
  const all = [...rows, ...fillers];
  const piece = (row: Row) => (row.norad === 40271 ? "2014-062A" : `2001-${String(row.norad % 1000).padStart(3, "0")}A`);
  const active = all.map((r) =>
    [
      `S${String(r.norad).padStart(5, "0")}`, piece(r), r.name, r.launch ?? "2001 Jan 1", "F", r.owner ?? "INTELU", "US", "US", "SSL", "US",
      "6320.000", "3000.000", "B", r.category ?? "COM", "-", "M", "35776", "35796", "0.01", r.lon ?? "10.0E", r.orbit ?? "GEO/S",
    ].join("\t"),
  );
  const geotab = all
    .filter((r) => (r.orbit ?? "GEO").startsWith("GEO"))
    .map((r) =>
      [
        `S${String(r.norad).padStart(5, "0")}`, piece(r), r.name, r.launch ?? "2001 Jan 1", "2001 Jan 9", "2026 Dec 27 1241", "1436.1", "35780.0", "",
        "35790.0", "", "0.01", "", "GEO/S", r.lon ?? "10.0E", r.drift ?? "+0.010W", r.tdate ?? "*", "P", "-",
      ].join("\t"),
    );
  const comment = "# Updated 2026 Dec 28";
  return {
    active: [ACTIVE_HEADER, comment, ...active, ""].join("\n"),
    geotab: [GEOTAB_HEADER, comment, ...geotab, ""].join("\n"),
    orgs: ORGS,
  };
}

/** CelesTrak's CSV with the given satellites and enough others to be believed. */
export function celestrakCsv(rows: { norad: number; lon: number }[] = []): string {
  const epoch = "2026-12-27T12:41:00.123456";
  const all = [...rows, ...Array.from({ length: FILLERS }, (_, i) => ({ norad: 70001 + i, lon: i }))];
  const turned = (((earthAngle(new Date("2026-12-27T12:41:00.123Z")) + 360) % 360) + 360) % 360;
  return [
    "OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT",
    ...all.map(
      ({ norad, lon }) =>
        `SAT ${norad},2001-001A,${epoch},1.00273791,.0002,.05,${turned},0,${(lon + 360) % 360},0,U,${norad},999,100,0,-.000001,0`,
    ),
  ].join("\r\n");
}
