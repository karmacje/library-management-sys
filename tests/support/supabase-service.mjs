// Test-only Supabase HTTP boundary. Real application SQL/RLS runs in isolated
// PostgreSQL; this fixture does not emulate or provision a hosted Auth project.
import http from "node:http";
import { createDatabase, seedAccounts, asUser, users } from "./database.mjs";
const db = await createDatabase();
await seedAccounts(db);
const sessions = new Map();
let nextSession = 0;
let unavailable = false;
const userPayload = (account) => ({ id: account.id, email: account.email, aud: "authenticated", role: "authenticated", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" });
function issueSession(account) {
  const id = ++nextSession;
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const access = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: account.id, aud: "authenticated", exp: Math.floor(Date.now()/1000)+3600 })}.fixture-signature-${id}`;
  const refresh = `test-refresh-${id}`;
  sessions.set(access, { account, refresh });
  return { access_token: access, refresh_token: refresh, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now()/1000)+3600, user: userPayload(account) };
}
function reply(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}
const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://127.0.0.1:54329");
    if (url.pathname === "/health") return reply(response, 200, { testFixture: true });
    let body = "";
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 4096) return reply(response, 413, {});
    }
    const input = body ? JSON.parse(body) : {};
    if (url.pathname === "/__test/unavailable" && request.method === "POST") {
      unavailable = input.enabled === true;
      return reply(response, 200, {});
    }
    if (unavailable && (url.pathname.startsWith("/auth/") || url.pathname.startsWith("/rest/"))) return reply(response, 503, { code: "unexpected_failure", msg: "Service unavailable" });
    const access = request.headers.authorization?.replace(/^Bearer /, "");
    const session = sessions.get(access);
    if (url.pathname === "/auth/v1/token" && request.method === "POST") {
      const account = url.searchParams.get("grant_type") === "refresh_token"
        ? [...sessions.values()].find((entry) => entry.refresh === input.refresh_token)?.account
        : Object.values(users).find((entry) => entry.email === input.email && input.password === "test-password");
      return account ? reply(response, 200, issueSession(account)) : reply(response, 400, { code: "invalid_credentials", msg: "Invalid login credentials" });
    }
    if (url.pathname === "/auth/v1/user") return session ? reply(response, 200, userPayload(session.account)) : reply(response, 401, { code: "bad_jwt", msg: "Invalid token" });
    if (url.pathname === "/auth/v1/logout") { sessions.delete(access); return reply(response, 204); }
    if (url.pathname === "/__test/revoke-staff" && request.method === "POST") {
      await db.query("delete from public.library_members where user_id=$1", [users.staff.id]);
      return reply(response, 200, {});
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      if (!session) return reply(response, 401, { code: "PGRST301", message: "Invalid token" });
      if (url.pathname === "/rest/v1/library_members") {
        const result = await asUser(db, session.account.id,
          "select role from public.library_members where library_id=$1 and user_id=$2",
          [url.searchParams.get("library_id")?.replace(/^eq\./, ""), url.searchParams.get("user_id")?.replace(/^eq\./, "")]);
        return reply(response, 200, result.rows);
      }
      if (url.pathname === "/rest/v1/rpc/read_catalog") {
        const result = await asUser(db, session.account.id, "select public.read_catalog($1,$2,$3,$4,$5,$6) as catalog",
          [input.p_library, input.p_genre, input.p_sub, input.p_search, input.p_sort, input.p_page]);
        return reply(response, 200, result.rows[0].catalog);
      }
    }
    reply(response, 404, { code: "not_found" });
  } catch (error) { reply(response, error.code === "42501" ? 403 : 400, { code: error.code || "invalid_request", message: "Test service request rejected" }); }
});
server.listen(54329, "127.0.0.1", () => process.stdout.write("Isolated Supabase test HTTP fixture ready\n"));
async function stop() { server.close(); await db.close(); process.exit(0); }
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
