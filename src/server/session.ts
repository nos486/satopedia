import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { findSession, SESSION_MS, type Session } from "./auth";

const COOKIE = "satopedia_admin";

export async function readToken(): Promise<string | null> {
  return (await cookies()).get(COOKIE)?.value ?? null;
}

export async function getSession(): Promise<Session | null> {
  const token = await readToken();
  return token ? findSession(getDb(), token) : null;
}

export async function setSessionCookie(token: string): Promise<void> {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MS / 1000,
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

/** For pages and server actions. Call it first in every one of them: layouts do not protect their pages. */
export async function requireAdmin(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/admin/login");
  if (session.mustChangePassword) redirect("/admin/password");
  return session;
}

/** For route handlers: the response to send instead when the caller may not go on. */
export async function denyApiAccess(): Promise<Response | null> {
  const session = await getSession();
  if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (session.mustChangePassword) return Response.json({ error: "password_change_required" }, { status: 403 });
  return null;
}
