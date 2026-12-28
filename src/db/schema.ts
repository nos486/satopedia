import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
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
  polSkewOffsetDeg: real("pol_skew_offset_deg"), // clockwise seen from Earth
  status: text("status", { enum: SATELLITE_STATUSES }).notNull(),
  confidence: text("confidence", { enum: CONFIDENCES }).notNull(),
  note: text("note"),
  lockedFields: text("locked_fields", { mode: "json" }).$type<string[]>().notNull(), // edited by an admin, never overwritten by sync
  ...source,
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
    entity: text("entity", { enum: ["satellite", "transponder"] }).notNull(),
    entityId: text("entity_id").notNull(),
    before: text("before", { mode: "json" }).$type<unknown>(),
    after: text("after", { mode: "json" }).$type<unknown>(),
  },
  (t) => [index("audit_batch").on(t.batchId), index("audit_entity").on(t.entity, t.entityId)],
);
