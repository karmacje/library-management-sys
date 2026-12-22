import { AccessError, checkOrigin, createRouteClient, errorResponse, readJson, requireMember } from "@/lib/supabase/route-client";
export async function POST(request: Request) {
  try {
    const { client, config, reply } = await createRouteClient();
    checkOrigin(request, config.origin);
    const member = await requireMember(client, config.libraryId);
    if (member.role !== "admin") throw new AccessError(403, "admin-required", "Admin required.");
    const input = await readJson(request);
    const { data, error } = await client.rpc("mutate_taxonomy", { p_library: config.libraryId, p_input: input });
    if (error?.code === "42501") throw new AccessError(403, "admin-required", "Admin required.");
    if (error && ["22023","22P02","23505","23514","23502","23503"].includes(error.code)) throw new AccessError(400, "invalid-input", "Check unique names, keep one sub-genre, and select a replacement for occupied categories.");
    if (error) throw new Error("Taxonomy unavailable");
    return reply(data);
  } catch (error) { return errorResponse(error); }
}
