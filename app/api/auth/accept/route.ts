import { AccessError, checkOrigin, createRouteClient, errorResponse, readJson, requireMember } from "@/lib/supabase/route-client";
import { membershipError, uuid } from "@/lib/supabase/membership";

export async function POST(request: Request) {
  const context = await createRouteClient().catch(() => null);
  if (!context) return errorResponse(new Error("Invitation setup unavailable"));
  const { client, config, reply } = context;
  try {
    checkOrigin(request, config.origin);
    const input = await readJson(request);
    if (Object.keys(input).some((key) => !["invitation", "tokenHash", "setPassword", "email", "password"].includes(key))) throw new AccessError(400, "invalid-input", "Unexpected invitation fields.");
    const invitation = uuid(input.invitation);
    const minimum = input.tokenHash || input.setPassword === true ? 12 : 1;
    if (typeof input.password !== "string" || input.password.length < minimum || input.password.length > 1024) throw new AccessError(400, "invalid-input", "Enter your existing password, or use at least 12 characters when choosing a new password.");
    const { data: { user: currentUser } } = await client.auth.getUser();
    // Never silently replace another member's session with an invitation.
    if (currentUser && input.tokenHash) throw new AccessError(409, "session-exists", "Sign out of the library first, or open the invitation in a private window.");
    if (input.tokenHash) {
      if (typeof input.tokenHash !== "string" || !/^[a-zA-Z0-9_-]{20,256}$/.test(input.tokenHash)) throw new AccessError(400, "invalid-invitation", "The invitation link is invalid.");
      const { error } = await client.auth.verifyOtp({ token_hash: input.tokenHash, type: "invite" });
      if (error) throw new AccessError(400, "invalid-invitation", "This invitation link is invalid, expired, or already used. Ask your Admin for help.");
    } else if (input.setPassword === true) {
      if (!currentUser) throw new AccessError(400, "invalid-invitation", "Reopen the complete invitation link from your email to verify it before choosing a password.");
    } else {
      // The existing-account form promises password sign-in. Authenticate the
      // submitted account even if another account already has a cookie here.
      if (typeof input.email !== "string" || input.email.length > 254) throw new AccessError(400, "invalid-input", "Enter the invited account's email and password.");
      const { error } = await client.auth.signInWithPassword({ email: input.email.trim(), password: input.password });
      if (error) throw new AccessError(401, "sign-in-failed", "Email or password was not accepted.");
    }
    const { data: allowed, error: checkError } = await client.rpc("check_staff_invitation", { p_library: config.libraryId, p_invitation: invitation });
    membershipError(checkError);
    if (!allowed) throw new AccessError(403, "invalid-invitation", "This invitation is cancelled, expired, or belongs to another account.");
    if (input.tokenHash || input.setPassword === true) {
      const { error } = await client.auth.updateUser({ password: input.password });
      if (error) throw new AccessError(400, "password-rejected", "Password could not be set. Try a stronger password and submit again.");
    }
    const { error } = await client.rpc("accept_staff_invitation", { p_library: config.libraryId, p_invitation: invitation });
    membershipError(error);
    const member = await requireMember(client, config.libraryId);
    return reply({ member, message: "Invitation accepted. You now have Staff access to the shared Catalog." });
  } catch (error) {
    // Keep a verified invite session only for retrying password setup. It has
    // no library membership yet; all normal APIs still refuse access.
    if (!(error instanceof AccessError && ["password-rejected", "session-exists", "invalid-input", "wrong-origin"].includes(error.code))) await client.auth.signOut({ scope: "local" });
    return errorResponse(error);
  }
}
