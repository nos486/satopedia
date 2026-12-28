import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { Network } from "@/lib/coverage";
import {
  BANDS,
  POLARIZATIONS,
  SYSTEMS,
  SATELLITE_STATUSES,
  CONFIDENCES,
  TRANSPONDER_STATUSES,
  ORIGINS,
  QUALITIES,
  AUDIT_ACTIONS,
  PURPOSES,
  REGIONS,
  REVIEW_KINDS,
  SYNC_SOURCES,
} from "./options";

const source = {
  sourceName: text("source_name").notNull(),
  sourceUrl: text("source_url"),
  verifiedAt: text("verified_at"), // ISO date
};

export const satellites = sqliteTable("satellites", {
  slug: text("slug").primaryKey(),
  nameEn: text("name_en").notNull(),
  nameFa: text("name_fa"),
  descriptionEn: text("description_en"),
  descriptionFa: text("description_fa"),
  noradId: integer("norad_id"),
  orbitalPosition: real("orbital_position").notNull(), // degrees, east positive, west negative
  operator: text("operator").notNull(),
  launchDate: text("launch_date"), // YYYY, YYYY-MM or YYYY-MM-DD
  bands: text("bands", { mode: "json" }).$type<(typeof BANDS)[number][]>().notNull(),
  cosparId: text("cospar_id"), // launch and piece, such as 2014-004A
  purpose: text("purpose", { enum: PURPOSES }),
  manufacturer: text("manufacturer"),
  launchMassKg: real("launch_mass_kg"),
  country: text("country"), // GCAT's short code of the owner's state, such as US, F or TR
  polSkewOffsetDeg: real("pol_skew_offset_deg"), // clockwise seen from Earth
  status: text("status", { enum: SATELLITE_STATUSES }).notNull(),
  confidence: text("confidence", { enum: CONFIDENCES }).notNull(),
  note: text("note"),
  lockedFields: text("locked_fields", { mode: "json" }).$type<string[]>().notNull(), // edited by an admin, never overwritten by sync
  ...source,
});

/** What a source publishes about the channels and viewers of an orbital position, one row per service area. */
export const coverage = sqliteTable("coverage", {
  id: text("id").primaryKey(),
  positions: text("positions", { mode: "json" }).$type<number[]>().notNull(), // degrees, east positive
  areaEn: text("area_en").notNull(),
  areaFa: text("area_fa"),
  countries: text("countries", { mode: "json" }).$type<string[]>().notNull(), // main ones, as ISO 3166 codes
  regions: text("regions", { mode: "json" }).$type<(typeof REGIONS)[number][]>().notNull().default([]), // where the source names no countries
  tvChannels: integer("tv_channels"),
  hdChannels: integer("hd_channels"),
  radioStations: integer("radio_stations"),
  homesMillions: real("homes_millions"),
  viewersMillions: real("viewers_millions"),
  networks: text("networks", { mode: "json" }).$type<Network[]>().notNull(),
  platforms: text("platforms", { mode: "json" }).$type<string[]>().notNull(),
  sourceName: text("source_name").notNull(),
  sourceUrl: text("source_url"),
  asOf: text("as_of"), // YYYY, YYYY-MM or YYYY-MM-DD, the date of the figures
  visible: integer("visible", { mode: "boolean" }).notNull(),
  lockedFields: text("locked_fields", { mode: "json" }).$type<string[]>().notNull(), // as in satellites
});

export const transponders = sqliteTable(
  "transponders",
  {
    id: text("id").primaryKey(),
    orbitalPosition: real("orbital_position").notNull(),
    satelliteSlug: text("satellite_slug").references(() => satellites.slug), // null when only the position is known
    frequencyMHz: real("frequency_mhz").notNull(),
    polarization: text("polarization", { enum: POLARIZATIONS }).notNull(),
    symbolRateKs: integer("symbol_rate_ks").notNull(),
    fec: text("fec"),
    system: text("system", { enum: SYSTEMS }).notNull(),
    modulation: text("modulation"),
    beam: text("beam"),
    status: text("status", { enum: TRANSPONDER_STATUSES }).notNull(),
    origin: text("origin", { enum: ORIGINS }).notNull(),
    ...source,
  },
  (t) => [
    index("transponders_tuning").on(t.orbitalPosition, t.polarization, t.frequencyMHz),
    index("transponders_status").on(t.status),
    index("transponders_satellite").on(t.satelliteSlug),
  ],
);

export const channels = sqliteTable(
  "channels",
  {
    id: text("id").primaryKey(),
    transponderId: text("transponder_id")
      .notNull()
      .references(() => transponders.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    encrypted: integer("encrypted", { mode: "boolean" }),
    quality: text("quality", { enum: QUALITIES }),
  },
  (t) => [index("channels_transponder").on(t.transponderId)],
);

export const adminUsers = sqliteTable("admin_users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull(),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => adminUsers.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(), // epoch ms
});

export const loginAttempts = sqliteTable("login_attempts", {
  username: text("username").primaryKey(),
  failures: integer("failures").notNull(),
  lastFailedAt: integer("last_failed_at").notNull(), // epoch ms
});

export const auditLog = sqliteTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    batchId: text("batch_id").notNull(), // rows changed by one admin operation share a batch
    userId: text("user_id").notNull(),
    at: text("at").notNull(),
    action: text("action", { enum: AUDIT_ACTIONS }).notNull(),
    entity: text("entity", { enum: ["satellite", "transponder", "coverage"] }).notNull(),
    entityId: text("entity_id").notNull(),
    before: text("before", { mode: "json" }).$type<unknown>(),
    after: text("after", { mode: "json" }).$type<unknown>(),
  },
  (t) => [index("audit_batch").on(t.batchId), index("audit_entity").on(t.entity, t.entityId)],
);

/** One attempt to read an outside source. */
export const syncRuns = sqliteTable(
  "sync_runs",
  {
    id: text("id").primaryKey(),
    source: text("source", { enum: SYNC_SOURCES }).notNull(),
    startedAt: integer("started_at").notNull(), // epoch ms
    finishedAt: integer("finished_at"),
    status: text("status", { enum: ["running", "ok", "failed"] }).notNull(),
    fetched: integer("fetched", { mode: "boolean" }).notNull(), // false when an admin uploaded the files
    error: text("error"),
    counts: text("counts", { mode: "json" }).$type<Record<string, number>>(),
  },
  (t) => [index("sync_runs_source").on(t.source, t.startedAt)],
);

/** Latest orbit of every geosynchronous satellite, from CelesTrak. Replaced as a whole by each sync. */
export const orbits = sqliteTable("orbits", {
  noradId: integer("norad_id").primaryKey(),
  name: text("name").notNull(),
  epoch: text("epoch").notNull(), // UTC
  longitude: real("longitude").notNull(), // degrees at the epoch, east positive
  inclination: real("inclination").notNull(),
  driftDegPerDay: real("drift_deg_per_day").notNull(), // east positive
});

/** What a sync found but must not decide by itself. A dismissed item stays, so that it is not asked again. */
export const reviewItems = sqliteTable("review_items", {
  id: text("id").primaryKey(), // kind and subject, so that a repeated sync finds its own item
  kind: text("kind", { enum: REVIEW_KINDS }).notNull(),
  dismissed: integer("dismissed", { mode: "boolean" }).notNull(),
  data: text("data", { mode: "json" }).$type<unknown>().notNull(),
  updatedAt: text("updated_at").notNull(),
});
