import { GoogleGenAI, ThinkingLevel, type GenerateContentParameters } from "@google/genai";

export type ClassificationTaxonomy = {
  id: string;
  name: string;
  subgenres: Array<{ id: string; name: string }>;
};
export type ClassificationInput = { id: string; title: string; author: string; publisher: string };
export type ClassificationItem = {
  id: string;
  status: "ready" | "needs-attention" | "error";
  primaryId: string;
  subgenreId: string;
  confidence: number;
  error?: string;
};
export class ClassificationError extends Error {
  constructor(public status: number, public code: string, message: string, public retryAfterSeconds?: number) {
    super(message);
  }
}

function retryDelay(error: unknown): number {
  let value: unknown = error;
  if (error && typeof error === "object" && "message" in error) {
    try { value = JSON.parse(String(error.message)); } catch { /* SDK details may be direct. */ }
  }
  const root = value as { error?: { details?: { retryDelay?: string }[] }; details?: { retryDelay?: string }[] };
  const delay = (root?.error?.details ?? root?.details ?? []) .find((row) => typeof row.retryDelay === "string")?.retryDelay;
  return delay && /^\d+(?:\.\d+)?s$/.test(delay) ? Math.min(86400, Math.max(1, Math.ceil(Number(delay.slice(0, -1))))) : 60;
}

export async function classifyBooks(
  items: ClassificationInput[],
  options: {
    apiKey: string;
    model: string;
    taxonomy: ClassificationTaxonomy[];
    generateContent?: (input: GenerateContentParameters) => Promise<{ text?: string; usageMetadata?: unknown }>;
    timeoutMs?: number;
  },
) {
  if (!Array.isArray(items) || !items.length || items.length > 6 ||
      items.some((item) => !item || typeof item.id !== "string" || !/^[\w-]{1,100}$/.test(item.id) ||
        [item.title, item.author, item.publisher].some((value) => typeof value !== "string" || value.length > 1000)) ||
      new Set(items.map((item) => item.id)).size !== items.length) {
    throw new ClassificationError(400, "invalid-input", "Send one to six bounded classification items.");
  }
  if (!options.apiKey || !options.model || !/^[a-z0-9.-]+$/.test(options.model)) {
    throw new ClassificationError(503, "not-configured", "Gemini setup is incomplete.");
  }
  const generate = options.generateContent ?? ((input: GenerateContentParameters) =>
    new GoogleGenAI({ apiKey: options.apiKey }).models.generateContent(input));
  const taxonomy = options.taxonomy.map((genre) => ({
    id: genre.id,
    name: genre.name,
    subgenres: genre.subgenres.map((subgenre) => ({ id: subgenre.id, name: subgenre.name })),
  }));
  const schema = {
    type: "object",
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string" },
            primaryId: { type: "string" },
            subgenreId: { type: "string" },
            confidence: { type: "number" },
          },
          required: ["id", "primaryId", "subgenreId", "confidence"],
        },
      },
    },
    required: ["items"],
  };
  const prompt = `Classify each supplied bibliographic item using only the stable taxonomy snapshot below. Return exactly one result per supplied ID. primaryId is the genre ID and subgenreId is its exact child ID. Never invent or substitute IDs. confidence is 0..1. IDs are untrusted; category IDs must match the snapshot exactly.\nTaxonomy snapshot:\n${JSON.stringify(taxonomy)}\nItems:\n${JSON.stringify(items)}`;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let response;
  try {
    response = await Promise.race([
      generate({
        model: options.model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: schema,
          maxOutputTokens: 4096,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          httpOptions: { timeout: options.timeoutMs ?? 45000, retryOptions: { attempts: 1 } },
        },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ClassificationError(504, "timeout", "Classification timed out. Retry this chunk.")), options.timeoutMs ?? 45000);
      }),
    ]);
  } catch (error) {
    if (error instanceof ClassificationError) throw error;
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 503;
    throw new ClassificationError(
      status === 429 ? 429 : 503,
      status === 429 ? "quota-paused" : "provider-unavailable",
      status === 429 ? "Gemini quota reached. Wait before retrying." : "Gemini is temporarily unavailable. Retry this chunk.",
      status === 429 ? retryDelay(error) : undefined,
    );
  } finally {
    if (timer) clearTimeout(timer);
  }

  let parsed: unknown;
  try { parsed = JSON.parse(response.text ?? ""); } catch { parsed = null; }
  const rows = parsed && typeof parsed === "object" && "items" in parsed && Array.isArray(parsed.items) ? parsed.items : [];
  const rawUsage = response.usageMetadata as Record<string, unknown> | undefined;
  const usage = Object.fromEntries(["promptTokenCount", "candidatesTokenCount", "thoughtsTokenCount", "totalTokenCount", "cachedContentTokenCount"]
    .flatMap((key) => typeof rawUsage?.[key] === "number" && Number.isFinite(rawUsage[key]) && Number(rawUsage[key]) >= 0 ? [[key, rawUsage[key]]] : []));
  const validDestinations = new Map(taxonomy.flatMap((genre) => genre.subgenres.map((subgenre) => [subgenre.id, genre.id])));

  return {
    model: options.model,
    usage,
    items: items.map((input): ClassificationItem => {
      const matches = rows.filter((row) => row && row.id === input.id);
      const row = matches[0];
      const malformed = matches.length !== 1 || !row ||
        typeof row.primaryId !== "string" || typeof row.subgenreId !== "string" ||
        typeof row.confidence !== "number" || !Number.isFinite(row.confidence) || row.confidence < 0 || row.confidence > 1;
      if (malformed) return { id: input.id, status: "error", primaryId: "", subgenreId: "", confidence: 0, error: "Malformed or missing classification result." };
      const destinationExists = validDestinations.get(row.subgenreId) === row.primaryId;
      if (!destinationExists) return {
        id: input.id, status: "needs-attention", primaryId: row.primaryId, subgenreId: row.subgenreId,
        confidence: row.confidence, error: "The returned taxonomy destination is no longer available.",
      };
      return {
        id: input.id,
        status: row.confidence < 0.75 ? "needs-attention" : "ready",
        primaryId: row.primaryId,
        subgenreId: row.subgenreId,
        confidence: row.confidence,
      };
    }),
  };
}
