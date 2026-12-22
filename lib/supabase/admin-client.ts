import "server-only";
import { createClient } from "@supabase/supabase-js";
import { AccessError } from "./route-client";

// This client is used only to send Auth invitations, after a user-scoped
// Admin check and database authorization. Never use it for Catalog operations.
export function invitationMailer(url: string) {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key || key === "YOUR_SERVER_ONLY_SECRET_KEY") throw new AccessError(503, "invitations-not-configured", "Invitation email setup is incomplete. Ask the project owner to finish setup.");
  if (!key.startsWith("sb_secret_")) throw new AccessError(503, "invitations-not-configured", "Configure a server-only Supabase secret key for invitation emails.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(10_000) }) },
  });
}
