# Library LKKS: consolidated scope for confirmation

Status: approved by the user on December 18, 2026. Interface prototype implementation authorized on the prototype branch.

This consolidates the interview decisions and supplements PRD v1.6. Later explicit user decisions take precedence over the original PRD and reference architectures. The user approved the consolidated scope, including all proposed import rules below.

## 1. Delivery milestones

### Interface prototype on the prototype branch

- Build the Next.js interface using TypeScript, Tailwind CSS, shadcn/ui, and pnpm.
- Use mock catalog data and clearly labelled simulated AI processing, without requiring live credentials.
- Screens: capture/staging, processing progress/results, Needs Attention, library, taxonomy settings, and sign-in/admin interface previews.
- Proposed addition for confirmation: include a legacy import preview/mapping screen using fixtures reflecting the supplied workbook summary. Actual parsing/commit is validated during integration with real source files.
- Use the approved library layout and mobile behavior.

### Integrated MVP

- Connect real Gemini extraction/classification and Supabase Auth/PostgreSQL.
- Deliver CSV/Excel legacy catalog import as a required capability, not a forgotten future feature.
- Provide environment setup instructions and validate with real covers and actual import files.
- Evaluate AWS hosting after runtime requirements are known; no particular hosting service or free hosting guarantee is selected.

## 2. Book records and matching

- Core fields: title, author, publisher, copies; additionally genre/sub-genre and internal status/audit identifiers.
- No separate edition records, individually tracked physical copies, accession numbers, circulation, or borrowers.
- Automatic matching uses title + author + publisher, ignoring capitalization and repeated whitespace while preserving meaningful punctuation and accents.
- New scan: copies = 1. Matching scans increment copies. Matching scans within a chunk combine automatically.
- Missing metadata displays/exports as blank. Missing author/publisher alone does not prevent saving. Blanks are not wildcards for matching.
- Preserve existing classification on matches; classify each new distinct book only once.
- Retry-safe persistence prevents the same staged scan from counting twice, including concurrent/repeated saves.
- Staff can correct extraction errors, classification errors, and copy quantities. Record attributed changes.
- If a correction creates a match, combine counts and preserve the existing target's classification.
- Confirm whole-record deletion with title and copies count; distinguish it from removing one copy through a quantity correction.

## 3. Capture and two-stage AI processing

- Camera capture and image uploads stage covers before an explicit Start Processing action.
- Resize before staging: maximum 1280px longest edge, JPEG quality 0.82, preserve aspect ratio, never upscale.
- Process sequential chunks of up to six items, completing extraction, classification, and saving before the next chunk.
- Stage 1: Gemini receives separately identified cover images and returns structured bibliographic text, per-field confidence, and per-item status. Validate result IDs and structured fields server-side.
- Stage 2: the same Gemini model receives extracted text and active taxonomy; it returns genre/sub-genre and classification confidence. Do not resend images.
- Extraction may interpret obscured lettering using multimodal understanding and model knowledge. No Google Search grounding, web lookup, or source-tracking pipeline.
- Successful items save automatically; no routine OCR review or save-confirmation gates.
- Unrecognized titles, low-confidence results below 75%, and classification errors go to Needs Attention without blocking successful items. Confidence is a review signal, not a calibrated accuracy guarantee.
- Corrected extraction text proceeds to classification without another image call. Manual category corrections require no AI call.
- Freeze active batch membership. New captures wait for the next Start Processing action.
- Stop Processing finishes the active chunk and saves successes, then leaves later covers queued.
- Connection/timeouts/service errors pause affected work with Retry. Respect retry delays and retry only unfinished work.

## 4. One free-tier Gemini integration

- One server-only Gemini Developer API key from Google AI Studio and one free-tier multimodal model for both stages.
- No model fallback, alternative provider, automatic paid upgrade, or billing activation.
- gemini-4-hydrogen is a candidate pending actual project access, free-tier eligibility, and representative-cover tests; stop for agreement if unavailable.
- Use a project without paid billing enabled. Pause on exhausted quota rather than switching models.
- Verify model-specific thinking/media-resolution settings during implementation. Reference-app 12/20/25-second timeout/fallback settings are not adopted requirements.
- Track actual token usage; choose image media resolution using accuracy/token measurements. JPEG byte savings and chunking do not inherently guarantee image-token savings.
- Provide .env.example and local/deployment instructions for every credential/config value, including where to create the Google project/key and any required API enablement. User performs account/credential steps; never request secrets in chat.

## 5. Storage and shared access

- Supabase is the authoritative shared library catalog, not localStorage.
- One library, invitation-only email/password accounts, Admin and Staff roles. Configure the first admin during setup; defer OAuth and magic-link sign-in.
- Admins manage membership and taxonomy; staff scan and correct catalog records.
- Keep compressed cover blobs and preview URLs only in browser memory. Release images after successful save; retain problem-item images only until correction/discard or reload.
- No durable/cloud cover-image storage or retained thumbnails in this version.
- localStorage contains lightweight text/recovery metadata scoped to the user/library. No cover images or API secrets. Supabase Auth owns session handling separately.
- Reload loses unfinished image input, requiring recapture; recover eligible text-only work without recounting saved items. No closed-app background processing.

## 6. Library and taxonomy

- Approved two-level primary genre/sub-genre navigation above a searchable table, with selected-filter counts and separate title/copy totals.
- Catalog shows title/author, publisher, copies, and genre/sub-genre; open record details for corrections.
- Search applies within the selected genre/sub-genre; sort and browse without rendering all 9,900+ rows at once.
- Start with Non-Fiction, Fiction, and Children's Books; admins may add, rename, reorder, and remove primary genres/sub-genres.
- Proposed initial sub-genres for confirmation: use the legacy workbook's grouped categories listed below, replacing the earlier generic PRD seed where needed to preserve the existing organization.
- Category renames update linked display names; adding/renaming never launches catalog-wide AI reclassification.
- Reassign affected books before deletion. A batch uses its starting taxonomy snapshot; a deleted selected category sends affected results to Needs Attention.
- On mobile, prioritize camera capture, wrap genre controls, and allow horizontal table scrolling instead of squeezing columns.

## 7. Legacy CSV/Excel import: proposed handling for confirmation

Source: docs/legacy-workbook-summary.md, supplied by the user. The actual workbook/CSV has not been inspected. Sheet/range counts are not verified record counts.

- Support CSV and Excel workbook inputs (.xlsx/.xls), including both flat exports and this workbook's side-by-side layout. CSV contains one sheet only; a workbook can preserve all three sheets.
- Each source block has BOOK ID, BOOK TITLE, AUTHOR, PUBLISHER, COPIES; category banner on row 1, headers on row 2, records from row 3.
- Detect each five-column table independently, ignoring spacer columns, unused sheet extents, and trailing spaces in sheet names.
- Derive primary genre from sheet context and proposed sub-genre from the block banner. Do not infer a finer category from parenthetical descriptions without review.
- Preview source-to-taxonomy mappings and allow admin correction before import. Existing structured classifications should not require Gemini processing for all 9,900+ books.
- Skip fully blank and ID-only placeholder rows; report missing-title rows with other bibliographic content for correction rather than importing blank-title records.
- Preserve blank authors/publishers. Preserve valid explicit copy quantities. Proposed rule: require an admin-approved default for missing copies, suggesting 1 with a visible affected-row count; never silently invent stock quantities. Reject invalid counts into the import report.
- Treat BOOK ID as source provenance only, since identifiers may repeat between blocks and individual accession tracking is out of scope.
- Normalize/match using the same catalog key. Sum valid source copies for duplicate records on an intentional first import; checkpoint/import-row identities prevent reruns from adding them again.
- Show duplicate quantity totals and conflicting classifications before committing. Proposed rule: retain an existing catalog category; unresolved conflicts between new source rows require an import mapping decision without automatic AI reclassification.
- Parse off the main thread; commit in bounded chunks (PRD default 500 rows), with progress, retry/resume, and a downloadable skipped/error report.
- Retain only the data/checkpoints required for the import; finalized records live in Supabase. Do not place the entire source workbook or catalog in localStorage.

### Proposed legacy category mapping

| Primary genre | Source category used as sub-genre |
| --- | --- |
| Non-Fiction | Biography, History & Society |
| Non-Fiction | Self-Help, Lifestyle & Practical |
| Non-Fiction | Education, Science, Arts & Literature |
| Children's Books | Early Children's Books |
| Children's Books | Children's Fiction |
| Children's Books | Children's Non-Fiction |
| Fiction | Speculative Fiction |
| Fiction | Literary & Historical Fiction |
| Fiction | Genre Fiction |
| Fiction | Manga |
| Fiction | Graphics |

The summarized data ranges total 10,581 possible data-row positions, including known ID-only placeholders. They do not establish 10,581 actual titles or physical copies. Report actual valid rows, distinct catalog titles, and total copies separately after parsing.

## 8. Exports and completion criteria

- UTF-8 CSV: title, author, publisher, copies, genre, sub_genre; blank missing values, one row per catalog record, respecting search/taxonomy filters.
- Completed processing results also offer Copy Text, Download .txt, and Download .md without further AI calls.
- Prototype acceptance: stage sample covers, simulate six-item processing, observe copy merging, correct errors, navigate genres/sub-genres, and export the current view. Proposed import preview demonstrates the legacy mapping and missing-copy decisions.
- Integrated acceptance: validate real images, role-based shared access, retry-safe copy counting, deletion/reassignment behavior, filtered exports, and actual large-file import/reimport recovery.
- Measure performance on representative data. PRD latency/accuracy figures are targets to test, not unverified guarantees.

## 9. Deferred

- Open-source distribution mode and five-book cap.
- PDF/Word/unstructured-document ingestion; CSV/Excel import remains in scope.
- Circulation/loans, separate editions, accession tracking, retained cover images, approximate title matching, web grounding, model fallback, and paid AI activation.

The user has confirmed this scope and the import rules. Build the interface milestone first; connect real services only in the integration milestone.
