import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AccessError, checkOrigin, createRouteClient, errorResponse, requireMember } from "@/lib/supabase/route-client";
import { classifyBooks, ClassificationError } from "@/lib/gemini-classification";
import { buildProcessingPlan, type ProcessingContext, type ProcessingItem } from "@/lib/process-catalog";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const invalid = (message: string) => new AccessError(400, "invalid-input", message);

const isCategory = (value: unknown): value is { id: string; name: string } =>
  !!value && typeof value === "object" && "id" in value && typeof value.id === "string" && UUID.test(value.id) &&
  "name" in value && typeof value.name === "string" && value.name.length <= 120;

async function readInput(request: Request): Promise<{ items: ProcessingItem[]; taxonomy?: ProcessingContext["taxonomy"] }> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw invalid("Send valid JSON item data.");
  const reader = request.body?.getReader();
  if (!reader) throw invalid("Send valid JSON item data.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 262144) { await reader.cancel(); throw invalid("The processing request is too large."); }
    chunks.push(value);
  }
  let input: unknown;
  try { input = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw invalid("Send valid JSON item data."); }
  const items = input && typeof input === "object" && "items" in input ? input.items : undefined;
  if (!Array.isArray(items) || items.length < 1 || items.length > 6 ||
      items.some((item) => !item || typeof item !== "object" ||
        typeof item.id !== "string" || !/^[\w-]{1,100}$/.test(item.id) ||
        typeof item.title !== "string" || !item.title.trim() || item.title.length > 1000 ||
        typeof item.author !== "string" || item.author.length > 1000 ||
        typeof item.publisher !== "string" || item.publisher.length > 1000 ||
        typeof item.receipt !== "string" || !UUID.test(item.receipt)) ||
      new Set(items.map((item) => item.id)).size !== items.length ||
      new Set(items.map((item) => item.receipt)).size !== items.length) {
    throw invalid("Send one to six items with unique IDs and UUID receipts.");
  }
  // The batch's starting snapshot only limits what Gemini is offered; the
  // database revalidates the chosen identifier when saving.
  const taxonomy = input && typeof input === "object" && "taxonomy" in input ? input.taxonomy : undefined;
  if (taxonomy !== undefined && (!Array.isArray(taxonomy) || taxonomy.length > 200 ||
      taxonomy.some((genre) => !isCategory(genre) || !("subgenres" in genre) || !Array.isArray(genre.subgenres) ||
        genre.subgenres.length > 200 || !genre.subgenres.every(isCategory)))) {
    throw invalid("Send a valid taxonomy snapshot.");
  }
  return { items: items as ProcessingItem[], taxonomy: taxonomy as ProcessingContext["taxonomy"] | undefined };
}

async function readContext(client: SupabaseClient, libraryId: string, items: ProcessingItem[]): Promise<ProcessingContext> {
  const response = await client.rpc("read_processing_context", {
    p_library: libraryId,
    p_items: items.map(({ title, author, publisher }) => ({ title, author, publisher })),
  });
  if (response.error) throw new Error("Processing context unavailable");
  const context = response.data as ProcessingContext;
  if (!context || !Array.isArray(context.taxonomy) || !Array.isArray(context.books)) throw new Error("Invalid processing context");
  return context;
}

// A batch reads this once, when it starts.
export async function GET() {
  try {
    const { client, config, reply } = await createRouteClient();
    await requireMember(client, config.libraryId);
    return reply({ taxonomy: (await readContext(client, config.libraryId, [])).taxonomy });
  } catch (error) {
    return errorResponse(error);
  }
}

// Item status: "saved"; "attention" (needs a person); "error" (retry the same
// receipt later).
export async function POST(request: Request) {
  try {
    const { client, config, reply } = await createRouteClient();
    checkOrigin(request, config.origin);
    await requireMember(client, config.libraryId);
    const { items, taxonomy: snapshot } = await readInput(request);
    const context = await readContext(client, config.libraryId, items);
    const taxonomy = snapshot ?? context.taxonomy;
    const plan = buildProcessingPlan(context, items);
    const results = new Map<string, Record<string, unknown>>();
    let usage: Record<string, unknown> = {};
    const classified = new Map<string, Awaited<ReturnType<typeof classifyBooks>>["items"][number]>();

    if (plan.groups.length) {
      try {
        const response = await classifyBooks(plan.groups.map((group) => group.item), {
          apiKey: process.env.GEMINI_API_KEY ?? "",
          model: process.env.GEMINI_MODEL ?? "",
          taxonomy,
        });
        usage = response.usage;
        for (const group of plan.groups) {
          const row = response.items.find((candidate) => candidate.id === group.item.id)!;
          for (const id of group.itemIds) classified.set(id, row);
        }
      } catch (error) {
        // Existing matches below still save.
        const failure = error instanceof ClassificationError ? error : new ClassificationError(503, "classification-unavailable", "Classification is temporarily unavailable.");
        for (const group of plan.groups) for (const id of group.itemIds) {
          results.set(id, { id, status: "error", error: failure.message, code: failure.code, retryAfterSeconds: failure.retryAfterSeconds });
        }
      }
    }

    for (const item of items) {
      if (results.has(item.id)) continue;
      const classification = classified.get(item.id);
      const subgenreId = plan.existing.get(item.id)?.subgenreId ?? classification?.subgenreId;
      if (classification && classification.status !== "ready") {
        results.set(item.id, { id: item.id, status: "attention", error: classification.error ?? "Classification needs attention.", confidence: classification.confidence });
        continue;
      }
      const mutation = await client.rpc("contribute_scan", {
        p_library: config.libraryId,
        p_input: { receipt: item.receipt, title: item.title, author: item.author, publisher: item.publisher, subgenreId },
      });
      if (!mutation.error) results.set(item.id, { id: item.id, status: "saved", bookId: mutation.data?.book?.id ?? null });
      else if (mutation.error.code === "LK001") results.set(item.id, { id: item.id, status: "attention", error: "The classified taxonomy destination is no longer available." });
      else results.set(item.id, { id: item.id, status: "error", error: "The Catalog save failed.", code: mutation.error.code });
    }

    return reply({ items: items.map((item) => results.get(item.id)), usage, model: process.env.GEMINI_MODEL ?? "" });
  } catch (error) {
    return errorResponse(error);
  }
}
