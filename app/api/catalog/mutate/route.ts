import { AccessError, checkOrigin, createRouteClient, errorResponse, readJson, requireMember } from "@/lib/supabase/route-client";

export async function POST(request: Request) {
  try {
    const { client, config, reply } = await createRouteClient();
    checkOrigin(request, config.origin);
    await requireMember(client, config.libraryId);
    const input = await readJson(request);
    const { data, error } = await client.rpc("mutate_catalog", { p_library: config.libraryId, p_input: input });
    if (error?.code === "42501") throw new AccessError(403, "not-member", "Library membership required.");
    if (error && ["22023", "22P02", "23514", "23503", "22003"].includes(error.code)) throw new AccessError(400, "invalid-input", "Check the Book fields, category, positive integer Copies, and deletion confirmation. Refresh if the Book changed.");
    if (error) throw new Error("Catalog mutation unavailable");
    return reply(data);
  } catch (error) { return errorResponse(error); }
}
