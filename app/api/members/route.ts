import { checkOrigin, createRouteClient, errorResponse, readJson, requireAdmin, AccessError } from "@/lib/supabase/route-client";
import { invitationMailer } from "@/lib/supabase/admin-client";
import { membershipError, uuid } from "@/lib/supabase/membership";

export async function GET() {
  try {
    const { client, config, reply } = await createRouteClient();
    await requireAdmin(client, config.libraryId);
    const { data, error } = await client.rpc("read_membership_admin", { p_library: config.libraryId });
    membershipError(error);
    return reply(data);
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const { client, config, reply } = await createRouteClient();
    checkOrigin(request, config.origin);
    await requireAdmin(client, config.libraryId);
    const input = await readJson(request);
    if (Object.keys(input).some((key) => !["action", "email", "id"].includes(key))) throw new AccessError(400, "invalid-input", "Unexpected membership fields.");
    if (input.action === "cancel" || input.action === "remove") {
      const { error } = await client.rpc(input.action === "cancel" ? "cancel_staff_invitation" : "remove_staff_member", {
        p_library: config.libraryId, [input.action === "cancel" ? "p_invitation" : "p_user"]: uuid(input.id),
      });
      membershipError(error);
      return reply({ message: input.action === "cancel" ? "Invitation cancelled. It can no longer grant access." : "Staff access removed." });
    }
    if (input.action !== "invite" || typeof input.email !== "string" || input.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) throw new AccessError(400, "invalid-input", "Enter a valid email address.");
    const email = input.email.trim().toLowerCase();
    const { data, error } = await client.rpc("prepare_staff_invitation", { p_library: config.libraryId, p_email: email });
    membershipError(error);
    const acceptanceUrl = `${config.origin}/auth/accept?invitation=${uuid(data.id)}`;
    if (data.existingAccount) return reply({ message: "Existing account: share its acceptance link from the list. The recipient must sign in with that account. No email was sent." });
    let mailer;
    try { mailer = invitationMailer(config.url); }
    catch (setupError) {
      const { error: recordError } = await client.rpc("finish_invitation_delivery", { p_library: config.libraryId, p_invitation: data.id, p_delivery: "failed" });
      membershipError(recordError);
      throw setupError;
    }
    // Recheck after preparing the invitation; the privileged mailer never
    // decides who may administer membership or grants membership itself.
    await requireAdmin(client, config.libraryId);
    const { error: sendError } = await mailer.auth.admin.inviteUserByEmail(email, { redirectTo: acceptanceUrl });
    const definitiveFailure = sendError && (sendError.status ?? 500) < 500;
    const delivery = sendError ? (definitiveFailure ? "failed" : null) : "sent";
    if (delivery) {
      const { error: recordError } = await client.rpc("finish_invitation_delivery", { p_library: config.libraryId, p_invitation: data.id, p_delivery: delivery });
      membershipError(recordError);
    }
    if (sendError) throw new AccessError(503, "invitation-email-failed", definitiveFailure
      ? "Invitation email was rejected. No access was granted. Check email setup, then cancel this invitation before trying again."
      : "Email delivery could not be confirmed. No access is granted until acceptance. Refresh the list; do not resend blindly.");
    return reply({ message: "Invitation email sent. Staff access remains pending until the recipient accepts." });
  } catch (error) { return errorResponse(error); }
}
