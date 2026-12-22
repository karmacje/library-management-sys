import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ConfigurationError, supabaseConfig } from "./config";

export class AccessError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
const privateHeaders = () => new Headers({ "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0", "Pragma": "no-cache", "Expires": "0", "Vary": "Cookie" });
export function errorResponse(error: unknown) {
  if (error instanceof AccessError) return Response.json({ code: error.code, error: error.message }, { status: error.status, headers: privateHeaders() });
  return Response.json(error instanceof ConfigurationError
    ? { code: "not-configured", error: "Shared Catalog setup is not complete. Ask your library administrator to finish setup." }
    : { code: "unavailable", error: "The shared Catalog could not be reached. Try again." },
  { status: 503, headers: privateHeaders() });
}
// Only Route Handlers use this client: they can write refreshed session cookies
// before sending their response. No protected data is rendered in static HTML,
// so a Server Component/proxy refresh path is not needed for this slice.
export async function createRouteClient() {
  const config = supabaseConfig();
  const jar = await cookies();
  const headers = privateHeaders();
  const client = createServerClient(config.url, config.key, {
    cookieOptions: { httpOnly: true, secure: config.secureCookies, sameSite: "lax", path: "/" },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values, authHeaders) {
        for (const { name, value, options } of values) jar.set(name, value, { ...options, httpOnly: true, secure: config.secureCookies, sameSite: "lax" });
        for (const [name, value] of Object.entries(authHeaders)) headers.set(name, value);
      },
    },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000) }) },
  });
  return { client, config, reply: (body: unknown, status = 200) => Response.json(body, { status, headers }) };
}
export function checkOrigin(request: Request, origin: string) {
  if (request.headers.get("origin") !== origin) throw new AccessError(403, "wrong-origin", "Open the configured application URL before signing in or out.");
}
export async function requireMember(client: SupabaseClient, libraryId: string) {
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError && ((authError.status ?? 0) >= 500 || authError.name === "AuthRetryableFetchError")) throw new Error("Auth unavailable");
  if (authError || !user) throw new AccessError(401, "signed-out", "Sign in to read the shared Catalog.");
  const { data: membership, error } = await client.from("library_members").select("role").eq("library_id", libraryId).eq("user_id", user.id).maybeSingle();
  if (error) throw new Error("Membership check unavailable");
  if (!membership || !["admin", "staff"].includes(membership.role)) throw new AccessError(403, "not-member", "This account does not have access to this library. Contact the library administrator.");
  return { id: user.id, libraryId, email: user.email || "", role: membership.role as "admin" | "staff" };
}
export async function requireAdmin(client: SupabaseClient, libraryId: string) {
  const member = await requireMember(client, libraryId);
  if (member.role !== "admin") throw new AccessError(403, "admin-required", "Only Admins can manage library access.");
  return member;
}
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new AccessError(400, "invalid-input", "Send a valid JSON request.");
  const reader = request.body?.getReader();
  if (!reader) throw new AccessError(400, "invalid-input", "Send a valid JSON request.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) { await reader.cancel(); throw new AccessError(400, "invalid-input", "The request is too large."); }
    chunks.push(value);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new AccessError(400, "invalid-input", "Enter your email and password."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new AccessError(400, "invalid-input", "Send a valid JSON request.");
  return value;
}
export async function readCredentials(request: Request) {
  const value = await readJson(request);
  if (!value || typeof value.email !== "string" || typeof value.password !== "string" ||
      !value.email.trim() || value.email.length > 254 || !value.password || value.password.length > 1024) {
    throw new AccessError(400, "invalid-input", "Enter your email and password.");
  }
  return { email: value.email.trim(), password: value.password };
}
