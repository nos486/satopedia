import { denyApiAccess } from "@/server/session";

/** Any other admin address: strangers get the same 401 as everywhere, so the API's shape stays private. */
async function handle(): Promise<Response> {
  return (await denyApiAccess()) ?? Response.json({ error: "not_found" }, { status: 404 });
}

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT };
