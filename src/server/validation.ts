import { z } from "zod";
import {
  BANDS,
  CONFIDENCES,
  ORIGINS,
  POLARIZATIONS,
  PURPOSES,
  QUALITIES,
  REGIONS,
  SATELLITE_STATUSES,
  SYSTEMS,
  TRANSPONDER_STATUSES,
} from "@/db/options";
import { parseNetwork, splitList } from "@/lib/coverage";

// Every value arrives as text, from a form or a CSV cell. Empty text means "unknown" and becomes null.
const emptyToNull = (value: unknown) => {
  if (typeof value !== "string") return value ?? null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
};
const cell = <T extends z.ZodType>(schema: T) => z.preprocess(emptyToNull, schema);
const toNumber = (value: unknown) => {
  const text = emptyToNull(value);
  return typeof text === "string" && /^[+-]?\d+(\.\d+)?$/.test(text) ? Number(text) : text;
};
const numeric = <T extends z.ZodType>(schema: T) => z.preprocess(toNumber, schema);

const text = (max: number) => cell(z.string().max(max));
const optionalText = (max: number) => cell(z.string().max(max).nullable());

const position = numeric(
  z
    .number()
    .min(-180)
    .max(180)
    .transform((degrees) => {
      const rounded = Math.round(degrees * 100) / 100;
      return rounded === -180 ? 180 : rounded + 0; // one name for 180°, and no negative zero
    }),
);
const isoDate = cell(z.iso.date().nullable());
const webAddress = cell(z.url({ protocol: /^https?$/ }).max(500).nullable());

const partialDate = cell(
  z
    .string()
    .regex(/^\d{4}(-\d{2}(-\d{2})?)?$/)
    .refine((value) => z.iso.date().safeParse(`${value}-01-01`.slice(0, 10)).success)
    .nullable(),
);

export const slugSchema = cell(z.string().max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/));

export const satelliteFields = z.object({
  nameEn: text(120),
  nameFa: optionalText(120),
  descriptionEn: optionalText(5000),
  descriptionFa: optionalText(5000),
  noradId: numeric(z.number().int().min(1).max(999_999_999).nullable()),
  orbitalPosition: position,
  operator: text(120),
  launchDate: partialDate,
  bands: z
    .array(z.enum(BANDS))
    .transform((bands) => BANDS.filter((band) => bands.includes(band))),
  cosparId: cell(
    z
      .string()
      .regex(/^\d{4}-\d{3}[A-Z]{1,3}$/)
      .nullable(),
  ),
  purpose: cell(z.enum(PURPOSES).nullable()),
  manufacturer: optionalText(120),
  launchMassKg: numeric(z.number().positive().max(100_000).nullable()),
  country: optionalText(20),
  polSkewOffsetDeg: numeric(z.number().min(-90).max(90).nullable()),
  status: cell(z.enum(SATELLITE_STATUSES)),
  confidence: cell(z.enum(CONFIDENCES)),
  note: optionalText(2000),
  sourceName: text(200),
  sourceUrl: webAddress,
  verifiedAt: isoDate,
});

const checkbox = z.preprocess((value) => value === true || value === "on", z.boolean());

export const contentFields = z.object({
  nameFa: optionalText(120),
  textFa: optionalText(8000),
  textEn: optionalText(8000),
  model: optionalText(80),
  photoCredit: optionalText(200),
  photoLicence: optionalText(100),
  photoPage: webAddress,
  hidePhoto: checkbox,
});
export type ContentFields = z.infer<typeof contentFields>;

export const transponderFields = z.object({
  orbitalPosition: position,
  satelliteSlug: cell(z.string().max(80).nullable()),
  frequencyMHz: numeric(z.number().min(1000).max(50_000)),
  polarization: cell(z.enum(POLARIZATIONS)),
  symbolRateKs: numeric(z.number().int().min(100).max(200_000)),
  fec: cell(
    z
      .string()
      .regex(/^\d{1,3}\/\d{1,3}$/)
      .nullable(),
  ),
  system: cell(z.enum(SYSTEMS)),
  modulation: optionalText(40),
  beam: optionalText(80),
  status: cell(z.enum(TRANSPONDER_STATUSES)),
  origin: cell(z.enum(ORIGINS)),
  sourceName: text(200),
  sourceUrl: webAddress,
  verifiedAt: isoDate,
});

/** A list that arrives as text, or as it is stored. Repeated items are kept once. */
const list = <T extends z.ZodType>(item: T, parse: (text: string) => unknown = (text) => text) =>
  z.preprocess(
    (value) => (Array.isArray(value) ? value : typeof value === "string" ? splitList(value).map(parse) : []),
    z
      .array(item)
      .max(200)
      .transform((items) => [...new Map(items.map((entry) => [JSON.stringify(entry), entry])).values()]),
  );
const countryCode = z
  .string()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/);
const count = numeric(z.number().int().min(0).max(1_000_000).nullable());
const millions = numeric(z.number().positive().max(10_000).nullable());

export const coverageFields = z.object({
  positions: list(position).pipe(z.array(z.number()).min(1)),
  areaEn: text(200),
  areaFa: optionalText(200),
  countries: list(countryCode),
  regions: list(z.enum(REGIONS)),
  tvChannels: count,
  hdChannels: count,
  radioStations: count,
  homesMillions: millions,
  viewersMillions: millions,
  networks: list(
    z.object({ name: z.string().min(1).max(120), country: countryCode.nullable(), sourceUrl: webAddress }),
    parseNetwork,
  ),
  platforms: list(z.string().max(120)),
  sourceName: text(200),
  sourceUrl: webAddress,
  asOf: partialDate,
  // A form's checkbox sends "on", a CSV file "true".
  visible: z.preprocess((value) => value === true || value === "true" || value === "on", z.boolean()),
});

export const channelList = z
  .array(
    z.object({
      id: z.string().min(1).max(64),
      name: z.string().trim().min(1).max(120),
      encrypted: z.boolean().nullable(),
      quality: z.enum(QUALITIES).nullable(),
    }),
  )
  .max(200);

export type SatelliteFields = z.infer<typeof satelliteFields>;
export type CoverageFields = z.infer<typeof coverageFields>;
export type TransponderFields = z.infer<typeof transponderFields>;

/** The names of the fields that failed, in form order. */
export function invalidFields(error: z.ZodError): string[] {
  return [...new Set(error.issues.map((issue) => String(issue.path[0] ?? "")))];
}
