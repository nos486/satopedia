import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt, lte, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { adminUsers, loginAttempts, sessions } from "@/db/schema";
import { hashPassword, verifyPassword } from "./password";

export const MAX_FAILURES = 5;
export const LOCK_MS = 15 * 60 * 1000;
export const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
export const MIN_PASSWORD_LENGTH = 12;
const DEFAULT_CREDENTIAL = "admin";

export type Session = { userId: string; username: string; mustChangePassword: boolean };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function createDefaultAdminIfNone(db: Db): Promise<void> {
  if (await db.query.adminUsers.findFirst({ columns: { id: true } })) return;
  const passwordHash = await hashPassword(DEFAULT_CREDENTIAL);
  // The condition is checked again inside the statement, in case two requests get here together.
  await db.run(sql`
    INSERT INTO admin_users (id, username, password_hash, must_change_password)
    SELECT ${randomUUID()}, ${DEFAULT_CREDENTIAL}, ${passwordHash}, 1
    WHERE NOT EXISTS (SELECT 1 FROM admin_users)`);
}

/** Counts an attempt before the password is checked, so parallel guesses cannot slip past the limit. */
async function reserveAttempt(db: Db, username: string, now: number): Promise<boolean> {
  const windowStart = now - LOCK_MS;
  const [row] = await db
    .insert(loginAttempts)
    .values({ username, failures: 1, lastFailedAt: now })
    .onConflictDoUpdate({
      target: loginAttempts.username,
      set: {
        failures: sql`CASE WHEN last_failed_at <= ${windowStart} THEN 1 ELSE failures + 1 END`,
        // Attempts made while locked do not extend the lock.
        lastFailedAt: sql`CASE WHEN failures >= ${MAX_FAILURES} AND last_failed_at > ${windowStart} THEN last_failed_at ELSE ${now} END`,
      },
    })
    .returning();
  return row!.failures <= MAX_FAILURES;
}

async function createSession(db: Db, userId: string, now: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt: now + SESSION_MS });
  return token;
}

export type LoginResult = { ok: true; token: string } | { ok: false; reason: "invalid" | "locked" };

export async function login(db: Db, name: string, password: string, now = Date.now()): Promise<LoginResult> {
  const username = name.trim().toLowerCase().slice(0, 64);
  await db.batch([
    db.delete(loginAttempts).where(lte(loginAttempts.lastFailedAt, now - LOCK_MS)),
    db.delete(sessions).where(lte(sessions.expiresAt, now)),
  ]);
  if (!(await reserveAttempt(db, username, now))) return { ok: false, reason: "locked" };

  await createDefaultAdminIfNone(db);
  const user = await db.query.adminUsers.findFirst({ where: eq(adminUsers.username, username) });
  // An unknown name costs the same time as a wrong password.
  const matches = user ? await verifyPassword(password, user.passwordHash) : (await hashPassword(password), false);
  if (!user || !matches) return { ok: false, reason: "invalid" };

  await db.delete(loginAttempts).where(eq(loginAttempts.username, username));
  return { ok: true, token: await createSession(db, user.id, now) };
}

export async function findSession(db: Db, token: string, now = Date.now()): Promise<Session | null> {
  const [row] = await db
    .select({
      userId: adminUsers.id,
      username: adminUsers.username,
      mustChangePassword: adminUsers.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(adminUsers, eq(adminUsers.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now)));
  return row ?? null;
}

export async function logout(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export type PasswordResult = { ok: true; token: string } | { ok: false; reason: "wrong" | "short" | "same" | "locked" };

/** Changes the password, signs every other session out and returns a new session. */
export async function changePassword(
  db: Db,
  session: Session,
  current: string,
  next: string,
  now = Date.now(),
): Promise<PasswordResult> {
  if ([...next].length < MIN_PASSWORD_LENGTH) return { ok: false, reason: "short" };
  if (next === current) return { ok: false, reason: "same" };
  if (!(await reserveAttempt(db, session.username, now))) return { ok: false, reason: "locked" };
  const user = await db.query.adminUsers.findFirst({ where: eq(adminUsers.id, session.userId) });
  if (!user || !(await verifyPassword(current, user.passwordHash))) return { ok: false, reason: "wrong" };

  await db.batch([
    db
      .update(adminUsers)
      .set({ passwordHash: await hashPassword(next), mustChangePassword: false })
      .where(eq(adminUsers.id, user.id)),
    db.delete(sessions).where(eq(sessions.userId, user.id)),
    db.delete(loginAttempts).where(eq(loginAttempts.username, session.username)),
  ]);
  return { ok: true, token: await createSession(db, user.id, now) };
}
