import { AccessError, createRouteClient, errorResponse, requireMember, checkOrigin, readCredentials } from "@/lib/supabase/route-client";

export async function POST(request: Request) {
  try {
    const { client, config, reply } = await createRouteClient();
    checkOrigin(request, config.origin);
    const credentials = await readCredentials(request);
    const { error } = await client.auth.signInWithPassword(credentials);
    if (error) throw new AccessError(error.status === 429 ? 429 : (error.status ?? 0) >= 500 ? 503 : 401,
      "sign-in-failed", error.status === 429 ? "Too many sign-in attempts. Try again later." : (error.status ?? 0) >= 500 ? "Sign-in is temporarily unavailable. Try again." : "Email or password was not accepted.");
    try {
      const member = await requireMember(client, config.libraryId);
      return reply({ member });
    } catch (error) {
      await client.auth.signOut({ scope: "local" });
      throw error;
    }
  } catch (error) { return errorResponse(error); }
}
