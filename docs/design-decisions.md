# Design decisions

## Confirmed during the PRD interview

These decisions were explicitly accepted by the user after reading PRD v1.6. They amend its original requirements; the source PRD remains unchanged.

- Deliver capture, OCR, automatic classification, exception correction, library browsing, CSV export, and editable taxonomy. Legacy CSV/Excel import of the existing 9,900+ book collection is a required product capability, reiterated by the user after the initial deferral. Its import-preview prototype and integrated implementation sequencing are approved in docs/mvp-scope.md. Defer the open-source edition and unstructured document import.
- Use a shared library catalog with individual staff accounts instead of private per-user catalogs.
- Use book records with title, author, publisher, and copies; do not create separate edition or individual-copy records. Automatically match normalized title + author + publisher against the shared catalog. Matches increment copies; unmatched scans create a record with copies = 1. This latest approval supersedes the earlier no-matching/new-row-per-scan decision. No separate matching screen is required.
- The latest explicit workflow correction supersedes earlier approval of routine review gates: scan covers, process/extract text, then automatically categorize genres and sub-genres using AI. Manual intervention is limited to unrecognized titles and other AI errors, not routine confirmation of successful results. Successfully extracted and classified records save automatically as each chunk completes.
- Treat the PRD's latency and throughput numbers as goals to benchmark, rather than fixed launch requirements. Prioritize accuracy, visible progress, and reliable retry/resume.
- Serve one library with invitation-only accounts. Admins manage membership and taxonomy; Staff capture, review, and edit the catalog. No public registration.
- Keep loans, borrowers, and circulation outside the first release.
- Keep compressed cover images and preview URLs in temporary browser memory, not IndexedDB, localStorage, or cloud storage. Release successful images after saving; retain error-item images in memory until corrected or discarded. Reloading loses pending images, which must be recaptured. This supersedes the earlier durable image staging and optional thumbnail retention design.
- Supabase remains the authoritative shared catalog. Use localStorage only for lightweight text/results and recovery metadata, scoped to the signed-in user/library; never store cover images or credentials there. Lightweight local recovery does not replace the shared cloud catalog.
- Use Google's native Gemini Developer API with one server-only key from Google AI Studio and one free-tier multimodal model for both stages. No automatic fallback model, provider switching, paid upgrade, or billing activation. Use a project without paid billing enabled and verify its free-tier status during setup; a single API key alone is not a cost safeguard. This supersedes the prior OpenAI-compatible-interface decision and any proposed multi-model fallback policy. Model selection and credentials belong in server environment variables.
- If free-tier quota is exhausted, pause processing, preserve completed saves and recoverable text work, and allow retry later. Do not attempt another model to bypass quota. Pending images remain subject to the temporary-memory limitation.
- When environment configuration is implemented, provide a tracked placeholder example and instructions identifying each variable, where to obtain it, what Google project/API setup is required, and where to insert it locally and in deployment. The user will perform account, project, API-enablement, and credential steps manually; do not ask them to share keys in chat.
- AWS free-tier hosting is the user's intended deployment direction, pending evaluation of the actual runtime requirements and available offering. No hosting service or cost guarantee has been selected.

- No accession numbers or individual-copy identifiers.
- Retain genre/sub-genre classification, dynamic taxonomy settings, filtering, and CSV export alongside the four core book fields.
- Retried saves and double-clicks must not count the same staged item twice. Staff may correct copy counts manually, with attribution of changes.
- Exact normalized title + author + publisher matching is automatic. Ignore capitalization and repeated whitespace, preserving meaningful punctuation and accents. No approximate matching or automatic missing-field enrichment of existing catalog records.
- Missing metadata is blank in extraction output, catalog display, and exports, never the literal Unknown. Normalize absent author/publisher to empty strings for matching; blanks are not wildcards. Same-title entries with different author/publisher values remain separate; identical normalized triples, including matching blanks, merge. An unreadable title still goes to Needs Attention rather than becoming a blank-title catalog entry.
- On a repeat match, preserve the existing genre/sub-genre and increment copies; classify only new records, avoiding unnecessary classification calls and overwriting established classifications.
- Keep the MVP focused on cover capture, AI text extraction in small sequential chunks, categorization, genre/sub-genre assignment, and automatic copy counting. Handle decorative titles and cover distractions in the AI extraction stage.
- Admins can add or remove primary genres as well as sub-genres. This supersedes the PRD's three fixed primary genres.
- Process sequential chunks of up to six covers for extraction and six text records for classification; the last chunk may be smaller. This supersedes the earlier five-item chunk size. Chunking reduces request overhead and bounds request size; it does not inherently reduce total image tokens.
- Complete each chunk's extraction, classification of new records, and saving before starting the next chunk. Error items are isolated and do not block successful items.
- Before staging, resize images to a maximum 1280px longest edge at JPEG quality 0.82, preserving aspect ratio and never upscaling. Benchmark smaller sizes later before reducing text readability; Gemini media resolution remains to be selected through representative-cover tests.
- Require reassignment of affected books before deleting a primary genre or sub-genre; empty categories may be deleted directly.
- Seed the three approved primary genres and eleven legacy category groups from docs/mvp-scope.md, with all categories editable by admins. Adding or renaming categories does not automatically reclassify existing records or trigger AI calls. Renames update the category name shown on linked records without changing their category assignment; deletion requires reassignment.
- A recognized title with a successful classification may save automatically even when author or publisher is blank. Missing optional metadata alone does not trigger Needs Attention.
- Duplicate normalized title/author/publisher triples within one chunk combine automatically, with copies equal to the number of distinct staged scans. Classify each new distinct book once.
- If correction of an AI error makes a catalog record match another record, combine their copy counts automatically, preserving the existing target's classification and recording the correction. No separate matching screen.
- Connection failures, timeouts, and Gemini service errors pause affected work with a Retry action. Preserve successful results, retry unfinished items using the same model, and respect Google's supplied retry delay.
- Freeze the active batch's membership when Start Processing is pressed. Newly captured/uploaded covers remain staged for the next explicit Start Processing action while the active batch runs.
- Stop Processing finishes the current chunk, saves its successful results, then stops before another chunk starts. Remaining covers stay queued in temporary memory.
- Each batch uses the taxonomy snapshot present at processing start. If a chosen category has been deleted before saving, affected items go to Needs Attention for reassignment rather than silently receiving another category.
- CSV export respects active taxonomy filters and search, with title, author, publisher, copies, genre, and sub-genre columns, blank missing fields, and one row per catalog record.
- Completed batch results also support Copy Text, Download .txt, and Download .md using the same six catalog fields without additional AI calls.
- Use invitation-only email/password login for the MVP; defer OAuth and magic-link login. Configure the initial admin during setup; admins invite staff through Supabase Auth.
- Removing an entire catalog record requires confirmation showing its title and copies count. Keep quantity corrections distinct from whole-record deletion.
- Correcting an extraction error automatically retries classification using corrected text, without another image-extraction call. Save on success; keep unresolved errors in Needs Attention.
- Staff may correct genre/sub-genre directly without another AI call. Save immediately and preserve the correction on later matching scans.
- Approved library prototype direction: two-level genre/sub-genre navigation above a searchable table. Show title/author, publisher, copies, and genre/sub-genre; distinguish title counts from physical-copy counts. Search narrows the selected taxonomy view, and CSV export follows its filters. Book titles open details for exception correction. Use the interactive library preview shown in the design interview as the visual reference.
- Build the first interface milestone with mock data and clearly labelled simulated six-item AI processing before connecting real Gemini/Supabase services. Include scanning/staging, Needs Attention, library, and admin taxonomy screens.
- On phones prioritize camera capture; wrap genre tabs and allow horizontal table scrolling where necessary, keeping all fields readable and accessible.
- Prototype review requires staging sample covers, simulated processing, automatic copy merging, error correction, category navigation, and filtered exports. Validate real AI accuracy, authentication, shared persistence, and deployment during service integration.
- The supplied workbook summary describes side-by-side five-column tables across three sheets, with category banners on row 1, field headers on row 2, and data from row 3. Legacy categories resolve under Non-Fiction, Fiction, and Children's Books. This does not revoke the approved ability for admins to manage primary genres.

- Unrecognized titles and classification failures enter Needs Attention without stopping the remaining items. Allow correction or retake for problematic items only.
- Use one Gemini API key and the same free-tier multimodal model for two distinct sequential stages: stage 1 receives cover images and extracts bibliographic text; stage 2 receives that text plus the active taxonomy and categorizes it. No separate OCR provider, Google Search grounding, web lookup, or additional enrichment pipeline is required. This supersedes the earlier interpretation of knowledge grounding.
- Extraction may reconstruct obscured text using the model's image understanding and knowledge, with Needs Attention available for errors. Do not introduce extra source-tracking or source-review workflows.
- Retain the PRD's 75% confidence threshold for Needs Attention, treating AI confidence as a review signal rather than a calibrated accuracy guarantee.
- Preserve completed saves and recover lightweight extracted-text work after interruption without duplicate saves. On reload, unfinished image extraction requires recapture because images exist only in memory. Closed-app background processing is outside the MVP.

## Model selection research

- On December 18, 2026, Google's model documentation lists gemini-4-hydrogen with image and text input, and its API pricing page lists free-tier input/output. Candidate as the single model for both stages, subject to actual project availability, free-tier verification, quota, and representative-cover testing. If unavailable, stop and agree on a replacement rather than automatically falling back.
- Sources: https://aistudio.google.com/docs/models and https://aistudio.google.com/docs/pricing#gemini-4-hydrogen.
- The user's student Google AI subscription is not evidence of API project entitlement or quota; verify the project's API access in AI Studio during configuration.

## Current delivery status

The consolidated scope and import rules in docs/mvp-scope.md are approved. The interface prototype runs with session-only Catalog data, simulated processing/authentication, and fixture-only import. Real Gemini, Supabase access, durable recovery, and CSV/Excel ingestion remain integration work under spec #1. The supplied workbook has not been inspected; summary ranges are not verified Book or Copies counts. Open-source functionality remains deferred.

No ADRs have been written; these notes and the approved scope record the decisions.
