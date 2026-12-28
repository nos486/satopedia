import type { Region } from "@/db/options";

const list = (codes: string) => codes.split(" ");

const NORTH_AFRICA = list("DZ EG LY MA SD TN EH");
const WEST_AFRICA = list("BJ BF CV CI GM GH GN GW LR ML MR NE NG SN SL TG");
const EAST_AFRICA = list("BI KM DJ ER ET KE MG MW MU MZ RW SC SO SS TZ UG ZM ZW RE YT");
const MIDDLE_AFRICA = list("AO CM CF TD CG CD GQ GA ST");
const SOUTHERN_AFRICA = list("BW SZ LS NA ZA");
const NORDICS = list("DK FI IS NO SE FO AX");
const BALTICS = list("EE LV LT");
const EASTERN_EUROPE = list("BY BG CZ HU MD PL RO RU SK UA");
const CARIBBEAN = list("AG BS BB CU DM DO GD HT JM KN LC VC TT PR AW CW GP MQ KY TC VG VI AI MS BQ SX BL MF");

/**
 * The countries (ISO 3166) of each region that a source may name. They follow the UN's M49 regions, except
 * for three that M49 does not have: the Middle East, which here includes Iran and Turkey as it commonly does,
 * Central Europe, and the Baltics.
 */
export const COUNTRIES_OF: Record<Region, readonly string[]> = {
  "middle-east": list("AE BH CY EG IL IQ IR JO KW LB OM PS QA SA SY TR YE"),
  "north-africa": NORTH_AFRICA,
  "west-africa": WEST_AFRICA,
  "east-africa": EAST_AFRICA,
  "southern-africa": SOUTHERN_AFRICA,
  "sub-saharan-africa": [...WEST_AFRICA, ...EAST_AFRICA, ...MIDDLE_AFRICA, ...SOUTHERN_AFRICA, "SD"],
  europe: [
    ...NORDICS,
    ...BALTICS,
    ...EASTERN_EUROPE,
    ...list("GB IE IM JE GG AL AD BA HR GI GR VA IT MT ME MK PT SM RS SI ES XK AT BE FR DE LI LU MC NL CH"),
  ],
  "central-europe": list("AT CZ DE HU LI PL SK SI CH"),
  "eastern-europe": EASTERN_EUROPE,
  nordics: NORDICS,
  baltics: BALTICS,
  "central-asia": list("KZ KG TJ TM UZ"),
  "south-asia": list("AF BD BT IN MV NP PK LK"),
  "southeast-asia": list("BN KH ID LA MY MM PH SG TH TL VN"),
  "east-asia": list("CN HK JP KP KR MO MN TW"),
  oceania: list("AU NZ FJ PG SB VU NC PF WS TO KI TV NR PW FM MH GU MP AS CK NU"),
  "latin-america": [...list("AR BO BR CL CO EC FK GF GY PY PE SR UY VE BZ CR SV GT HN MX NI PA"), ...CARIBBEAN],
  caribbean: CARIBBEAN,
};
