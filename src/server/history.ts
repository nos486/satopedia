import { count, desc, eq, max, min, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { auditLog, adminUsers } from "@/db/schema";
import type { AuditEntry } from "./changes";

export const HISTORY_PAGE_SIZE = 25;

export async function listBatches(db: Db, page = 1) {
  const newest = sql<number>`max(${auditLog}.rowid)`;
  const [batches, totals] = await db.batch([
    db
      .select({
        batchId: auditLog.batchId,
        action: max(auditLog.action),
        at: min(auditLog.at),
        username: max(adminUsers.username),
        count: count(),
        sampleId: min(auditLog.id),
      })
      .from(auditLog)
      .leftJoin(adminUsers, eq(adminUsers.id, auditLog.userId))
      .groupBy(auditLog.batchId)
      .orderBy(desc(newest))
      .limit(HISTORY_PAGE_SIZE)
      .offset((Math.max(1, page) - 1) * HISTORY_PAGE_SIZE),
    db.select({ total: sql<number>`count(distinct ${auditLog.batchId})` }).from(auditLog),
  ]);
  return { batches, total: totals[0]!.total };
}

export function listEntries(db: Db, batchId: string, limit: number): Promise<AuditEntry[]> {
  return db.select().from(auditLog).where(eq(auditLog.batchId, batchId)).orderBy(sql`${auditLog}.rowid`).limit(limit);
}
