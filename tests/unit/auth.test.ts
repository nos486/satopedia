import { expect, test } from "vitest";
import { changePassword, findSession, LOCK_MS, login, logout, SESSION_MS } from "@/server/auth";
import { setUpTestDb } from "./test-db";

const ctx = setUpTestDb();
const now = Date.UTC(2026, 0, 1);

async function signIn(password = "admin", at = now) {
  const result = await login(ctx.db, "admin", password, at);
  if (!result.ok) throw new Error(result.reason);
  return { token: result.token, session: (await findSession(ctx.db, result.token, at))! };
}

test("the default admin exists only while there is no other, and must change the password", async () => {
  const { session } = await signIn();
  expect(session.mustChangePassword).toBe(true);
  const changed = await changePassword(ctx.db, session, "admin", "a much longer one", now);
  expect(changed.ok).toBe(true);
  expect(await login(ctx.db, "admin", "admin", now)).toEqual({ ok: false, reason: "invalid" });
  expect((await signIn("a much longer one")).session.mustChangePassword).toBe(false);
});

test("a new password needs 12 characters and must differ from the old one", async () => {
  const { session } = await signIn();
  expect(await changePassword(ctx.db, session, "admin", "elevenchars", now)).toEqual({ ok: false, reason: "short" });
  expect(await changePassword(ctx.db, session, "not it", "twelve chars!", now)).toEqual({ ok: false, reason: "wrong" });
  const first = await changePassword(ctx.db, session, "admin", "twelve chars!", now);
  expect(first.ok).toBe(true);
  expect(await changePassword(ctx.db, session, "twelve chars!", "twelve chars!", now)).toEqual({ ok: false, reason: "same" });
});

test("changing the password signs every older session out", async () => {
  const old = await signIn();
  const current = await signIn();
  const changed = await changePassword(ctx.db, current.session, "admin", "twelve chars!", now);
  expect(await findSession(ctx.db, old.token, now)).toBeNull();
  expect(await findSession(ctx.db, current.token, now)).toBeNull();
  expect(changed.ok && (await findSession(ctx.db, changed.token, now))).toBeTruthy();
});

test("five failures lock the name for 15 minutes, even for the right password", async () => {
  for (let i = 0; i < 5; i++) {
    expect(await login(ctx.db, "admin", "wrong", now)).toEqual({ ok: false, reason: "invalid" });
  }
  expect(await login(ctx.db, "admin", "admin", now + 1)).toEqual({ ok: false, reason: "locked" });
  expect(await login(ctx.db, "Admin ", "admin", now + LOCK_MS - 1)).toEqual({ ok: false, reason: "locked" });
  expect((await login(ctx.db, "admin", "admin", now + LOCK_MS)).ok).toBe(true);
});

test("parallel guesses do not get past the limit", async () => {
  const results = await Promise.all(Array.from({ length: 12 }, () => login(ctx.db, "admin", "wrong", now)));
  expect(results.filter((r) => !r.ok && r.reason === "invalid")).toHaveLength(5);
});

test("a session ends at logout and when it expires", async () => {
  const a = await signIn();
  await logout(ctx.db, a.token);
  expect(await findSession(ctx.db, a.token, now)).toBeNull();
  const b = await signIn();
  expect(await findSession(ctx.db, b.token, now + SESSION_MS)).toBeNull();
});
