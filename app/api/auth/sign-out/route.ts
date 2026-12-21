import { createRouteClient, errorResponse, checkOrigin } from "@/lib/supabase/route-client";

export async function POST(request: Request) {
  try {
    const { client, config, reply } = await createRouteClient();
    checkOrigin(request, config.origin);
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw new Error("Sign-out unavailable");
    return reply({ signedOut: true });
  } catch (error) { return errorResponse(error); }
}
