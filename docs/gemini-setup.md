# Gemini cover extraction

Issue #8 adds extraction only. Extracted text and confidence are review signals, not Catalog saves. Classification and automatic saves belong to later slices.

## Owner setup

1. In Google AI Studio, select the intended Google API project and create its API key. Check its API usage tier is **Free Tier** and that paid billing is not enabled; consumer/student subscription access is not API entitlement.
2. Put `GEMINI_API_KEY` and `GEMINI_MODEL` in the server's `.env.local` or private deployment environment. Never use `NEXT_PUBLIC_`, paste the key in chat, or commit it. Restart the server after changing configuration.
3. The owner delegated model selection for this project. The selected model is `gemini-3.5-flash-lite`. [Official model documentation](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) lists image input, structured JSON output and free standard-tier input/output. Project access must still be checked with the actual key; a model name alone is not evidence of access.
4. Verify the project's model metadata and one permissioned cover request. Stop on denied access, quota exhaustion or unsupported configuration. There is no automatic model replacement, paid fallback, grounding, caching or billing activation.

The native Google Gen AI SDK is pinned to 2.8.0, compatible with this repository's Node 20 runtime. The request uses supported minimal thinking and high media resolution, a bounded timeout and structured output. Overall and separate title/author/publisher confidence values must each be finite numbers from 0 to 1. Missing or malformed per-field confidence isolates the item as an error. Overall confidence below 75%, or confidence below 75% for a populated field, enters Needs Attention; missing titles also require review. Optional unknown author/publisher remain blank with confidence 0, displayed as unavailable, and do not alone require review. Confidence remains a model heuristic, not measured accuracy.

## User journey and limits

Sign in at `/catalog`, upload JPG/PNG/WebP images or use the rear-camera capture, then explicitly click **Start extraction / Retry**. Images are prepared in browser memory: JPEG quality 0.82, longest edge at most 1280px, preserved aspect ratio and no upscaling. Each source is limited to 20 MB; prepared covers must be at most 1 MB. Stage up to 24 covers; requests contain at most six separately identified images. Results and token usage appear below the queue. Nothing changes Catalog inventory.

Images and pending results are not stored across reload/sign-out. Reload requires recapture. Remove staged covers to release their object URLs. Authenticated requests are same-origin and require current library membership. The server keeps request bytes transiently and does not log or persist them. Provider errors are sanitized; 429 exposes Retry-After and pauses retry eligibility, and 503/timeout retain covers for explicit retry. No request automatically retries or activates another model.

Free-tier provider processing is subject to Google's applicable data terms; do not upload images without permission. Local in-memory handling does not imply that Google's service has no data processing or retention terms.

## Evidence and repeatable checks

On 2026-12-23 the configured project's metadata endpoint returned 200 for the selected model. One owner-permissioned cover produced valid structured extraction: *The First Emperor of China: The Greatest Archeological Find of Our Time*, author Arthur Cotterell, blank publisher, confidence 0.99. Reported usage: 1151 prompt tokens, 86 candidate tokens, 1237 total. This proves a bounded real image/JSON call, not representative accuracy or future quota availability. That probe preceded the per-field confidence repair; the repaired nested confidence schema still requires the fresh visible live batch verification. The owner supplied nine JPGs; broader accuracy validation belongs to #18.

Run `node --test scripts/gemini-extraction.test.mjs` for deterministic provider-boundary tests and the connected extraction browser journey for explicit start, seven images split into six plus one, item review states, and unchanged inventory. Stubs do not establish live project access. Production operation needs the private server variables above; ordinary test runs must not spend live quota.
