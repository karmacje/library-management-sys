import { AccessError, createRouteClient, errorResponse, requireMember } from "@/lib/supabase/route-client";

export async function GET(request: Request) {
  try {
    const { client, config, reply } = await createRouteClient();
    const member = await requireMember(client, config.libraryId);
    const query = new URL(request.url).searchParams;
    const page = Number(query.get("page") || "1");
    const genre = query.get("genre") || "All Books";
    const sub = query.get("sub") || "";
    const search = (query.get("search") || "").trim();
    const sort = query.get("sort") || "title";
    if (!Number.isInteger(page) || page < 1 || page > 100000 || genre.length > 120 || sub.length > 120 || search.length > 120 || !["title", "copies"].includes(sort)) throw new AccessError(400, "invalid-query", "Choose valid Catalog filters.");
    const { data, error } = await client.rpc("read_catalog", { p_library: config.libraryId, p_genre: genre, p_sub: sub, p_search: search, p_sort: sort, p_page: page });
    if (error?.code === "42501") throw new AccessError(403, "not-member", "This account does not have access to this library. Contact the library administrator.");
    if (error || !data || !Array.isArray(data.books) || !Array.isArray(data.taxonomy)) throw new Error("Catalog read unavailable");
    return reply({ ...data, member });
  } catch (error) { return errorResponse(error); }
}
