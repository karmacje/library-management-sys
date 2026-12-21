import "server-only";

export class ConfigurationError extends Error {}
export function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const libraryId = process.env.SUPABASE_LIBRARY_ID;
  const origin = process.env.APP_ORIGIN;
  if (!url || !key || !libraryId || !origin || url.includes("YOUR_PROJECT_REF") || key === "YOUR_PUBLISHABLE_KEY" || key.startsWith("sb_secret_")) throw new ConfigurationError();
  try {
    // Legacy anon keys are JWTs. Decode only to reject a misconfigured privileged
    // key; this is not token verification or an authorization decision.
    if (key.split(".").length === 3) {
      const payload = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8"));
      if (payload.role !== "anon") throw new Error();
    }
    const provider = new URL(url);
    const app = new URL(origin);
    for (const endpoint of [provider, app]) {
      if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
          (endpoint.protocol !== "https:" && !(endpoint.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)))) throw new Error();
    }
    if (provider.pathname !== "/" || app.pathname !== "/" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(libraryId)) throw new Error();
    return { url: provider.origin, key, libraryId, origin: app.origin, secureCookies: app.protocol === "https:" };
  } catch { throw new ConfigurationError(); }
}
