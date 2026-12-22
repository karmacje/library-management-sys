// Test-only Supabase HTTP boundary. Real application SQL/RLS runs in isolated
// PostgreSQL; this fixture does not emulate or provision a hosted Auth project.
import http from "node:http";
import { randomUUID } from "node:crypto";
import { createDatabase, seedAccounts, asUser, users } from "./database.mjs";
const db = await createDatabase();
await seedAccounts(db);
const sessions = new Map();
const accounts = new Map(Object.values(users).map((user) => [user.email, { ...user, password: "test-password" }]));
const mailbox = new Map(); // Isolated recipients only: nothing leaves loopback.
let mailFailure = false;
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
    if (url.pathname === "/__test/mail-failure" && request.method === "POST") { mailFailure = input.enabled === true; return reply(response, 200, {}); }
    if (url.pathname === "/__test/mailbox" && request.method === "GET") return reply(response, 200, mailbox.get(url.searchParams.get("email")) || null);
    if (url.pathname === "/__test/admin-role" && request.method === "POST") {
      await db.query("update public.library_members set role=$1 where user_id=$2", [input.role === "staff" ? "staff" : "admin",users.admin.id]);
      return reply(response, 200, {});
    }
    if (unavailable && (url.pathname.startsWith("/auth/") || url.pathname.startsWith("/rest/"))) return reply(response, 503, { code: "unexpected_failure", msg: "Service unavailable" });
    const access = request.headers.authorization?.replace(/^Bearer /, "");
    const session = sessions.get(access);
    if (url.pathname === "/auth/v1/invite" && request.method === "POST") {
      if (request.headers.apikey !== "sb_secret_isolated_test_key") return reply(response, 403, { msg: "Admin key required" });
      if (mailFailure) return reply(response, 429, { msg: "Email rate limited" });
      let account = accounts.get(input.email);
      if (!account) {
        account = { id: randomUUID(), email: input.email, password: null };
        accounts.set(account.email, account);
        await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,$2,null)", [account.id, account.email]);
      }
      const token = `isolated-invitation-${randomUUID()}`;
      mailbox.set(account.email, { token, account, url: `${url.searchParams.get("redirect_to")}#token_hash=${token}` });
      return reply(response, 200, userPayload(account));
    }
    if (url.pathname === "/auth/v1/verify" && request.method === "POST") {
      const letter = [...mailbox.values()].find((letter) => letter.token === input.token_hash && !letter.used);
      if (!letter || input.type !== "invite") return reply(response, 403, { msg: "Expired invite" });
      letter.used = true;
      await db.query("update auth.users set email_confirmed_at=now() where id=$1", [letter.account.id]);
      return reply(response, 200, issueSession(letter.account));
    }
    if (url.pathname === "/auth/v1/token" && request.method === "POST") {
      const account = url.searchParams.get("grant_type") === "refresh_token"
        ? [...sessions.values()].find((entry) => entry.refresh === input.refresh_token)?.account
        : [...accounts.values()].find((entry) => entry.email === input.email && entry.password && input.password === entry.password);
      return account ? reply(response, 200, issueSession(account)) : reply(response, 400, { code: "invalid_credentials", msg: "Invalid login credentials" });
    }
    if (url.pathname === "/auth/v1/user") {
      if (!session) return reply(response, 401, { code: "bad_jwt", msg: "Invalid token" });
      if (request.method === "PUT" && input.password) session.account.password = input.password;
      return reply(response, 200, userPayload(session.account));
    }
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
      const rpc = url.pathname.replace("/rest/v1/rpc/", "");
      const operations = {
        mutate_taxonomy: ["select public.mutate_taxonomy($1,$2) as result", [input.p_library,input.p_input]],
        mutate_catalog: ["select public.mutate_catalog($1,$2) as result", [input.p_library,input.p_input]],
        read_membership_admin: ["select public.read_membership_admin($1) as result", [input.p_library]],
        prepare_staff_invitation: ["select public.prepare_staff_invitation($1,$2) as result", [input.p_library,input.p_email]],
        finish_invitation_delivery: ["select public.finish_invitation_delivery($1,$2,$3) as result", [input.p_library,input.p_invitation,input.p_delivery]],
        cancel_staff_invitation: ["select public.cancel_staff_invitation($1,$2) as result", [input.p_library,input.p_invitation]],
        check_staff_invitation: ["select public.check_staff_invitation($1,$2) as result", [input.p_library,input.p_invitation]],
        accept_staff_invitation: ["select public.accept_staff_invitation($1,$2) as result", [input.p_library,input.p_invitation]],
        remove_staff_member: ["select public.remove_staff_member($1,$2) as result", [input.p_library,input.p_user]],
      };
      if (operations[rpc]) {
        const [sql, params] = operations[rpc];
        const result = await asUser(db, session.account.id, sql, params);
        return reply(response, 200, result.rows[0].result);
      }
    }
    reply(response, 404, { code: "not_found" });
  } catch (error) { reply(response, error.code === "42501" ? 403 : 400, { code: error.code || "invalid_request", message: "Test service request rejected" }); }
});
server.listen(54329, "127.0.0.1", () => process.stdout.write("Isolated Supabase test HTTP fixture ready\n"));
async function stop() { server.close(); await db.close(); process.exit(0); }
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
