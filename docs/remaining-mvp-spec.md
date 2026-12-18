## Problem Statement

LKKS staff need to catalog physical books rapidly and bring an existing collection of approximately 9,900+ books into one searchable, shared Catalog. Cover typography and artwork make manual transcription slow, while the existing workbook spreads books across side-by-side tables and inconsistent category labels. Staff need trustworthy copy counts, automatic organization, and useful exports without routine review of every successful scan or accidental paid AI usage.

The current interface prototype demonstrates navigation, capture/staging, six-item simulated processing, automatic matching, corrections, taxonomy management, fixture-based import mapping, and exports. Its Catalog, accounts, processing, audit events, and import protection are session-only simulations. The real shared service and large-file import are unbuilt. Live CSV ingestion was deliberately removed from the prototype and belongs to the integration work specified here.

## Solution

Complete and verify the approved interface, then replace its simulated services with invitation-only Supabase access, an authoritative shared Catalog, and one native free-tier Gemini integration. Keep the two AI stages separate: extract bibliographic text from cover images, then categorize new Books from extracted text using the active taxonomy. Process at most six items per stage request, save successful items automatically, and direct exceptions to Needs Attention.

Deliver a real CSV/Excel importer for the existing collection. Preserve known classifications by mapping legacy category blocks into three initial primary genres instead of spending Gemini tokens reclassifying every imported Book. Preview data-quality and copy-count decisions, commit in recoverable chunks, and prevent retries or repeated imports from silently inflating inventory.

### Delivery boundary

- First finish and verify the interface prototype, keeping its demo mode clearly labelled and independent of credentials.
- Connect real services in subsequent, independently testable slices. The existing prototype is the visual and interaction baseline, not proof that backend behavior exists.
- Do not rebuild already working screens merely to rename files or introduce abstractions. Separate their responsibilities only where service integration or meaningful tests require it.
- The integrated MVP is complete only after real image, access-control, import, recovery, and export acceptance tests pass.

## User Stories

1. As a librarian, I want one shared Catalog, so that my colleagues and I see the same Books and Copies.
2. As an administrator, I want to establish the initial Admin account, so that library access has an accountable owner.
3. As an administrator, I want to invite Staff rather than permit public registration, so that only authorized people can access the collection.
4. As a staff member, I want email/password sign-in and sign-out, so that my access and corrections are attributed to my account.
5. As an administrator, I want only Admins to manage members and taxonomy, so that Staff cannot change access policy or library organization inadvertently.
6. As a mobile librarian, I want rear-camera capture and local image previews, so that I can stage physical covers conveniently.
7. As a librarian, I want multiple JPG, PNG, or WebP uploads, so that existing cover photographs can join the same staging queue.
8. As a librarian, I want covers compressed before staging, so that uploads and browser memory use remain practical without sacrificing readable text.
9. As a librarian, I want to remove or replace a queued cover before processing, so that accidental captures do not become Catalog records.
10. As a librarian, I want an explicit Start Processing action, so that capturing a cover does not immediately spend AI quota.
11. As a librarian, I want a batch's membership fixed when it starts, so that its progress remains understandable while I capture more covers for the next batch.
12. As a librarian, I want processing in sequential chunks of up to six covers, so that large batches remain bounded and progress is visible.
13. As a librarian, I want Gemini to interpret cover images, including decorative lettering and visual distractions, so that bibliographic transcription is mostly automatic.
14. As a librarian, I want extraction to return title, author, and publisher separately, so that usable data reaches the next stage without text-format parsing.
15. As a librarian, I want missing author or publisher values left blank, so that the Catalog does not contain fabricated placeholder labels.
16. As a librarian, I want the same Gemini model to categorize extracted text using the library's genres and sub-genres, so that classification reflects our shelves.
17. As a librarian, I want recognized and categorized Books saved automatically, so that successful scans do not require confirmation clicks.
18. As a librarian, I want matching title/author/publisher values to increment Copies, so that repeated physical books do not create unnecessary rows.
19. As a librarian, I want identical Books within one chunk combined and classified once, so that copy counting and AI usage remain efficient.
20. As a librarian, I want existing classifications preserved on matching scans, so that AI does not overwrite previous corrections.
21. As a librarian, I want unreadable titles and uncertain or invalid AI results isolated in Needs Attention, so that other Books continue processing.
22. As a librarian, I want to correct extracted text and continue to classification without re-uploading the image, so that fixing an error does not repeat successful work.
23. As a librarian, I want to retake or replace an unreadable cover, so that image problems have a direct recovery path.
24. As a librarian, I want to correct a genre/sub-genre directly without another AI call, so that obvious classification errors are inexpensive to fix.
25. As a librarian, I want to stop after the current chunk, so that completed work is saved and remaining covers stay queued.
26. As a librarian, I want a clear paused state and Retry action for temporary service or connection errors, so that I can resume unfinished work.
27. As a librarian, I want retries, double-clicks, and concurrent saves prevented from counting the same staged scan twice, so that inventory remains accurate.
28. As a librarian, I want successful images released and problem images retained temporarily, so that image storage does not accumulate.
29. As a librarian, I want an accurate warning about losing pending images on reload, so that I know when recapture will be necessary.
30. As a librarian, I want eligible extracted-text work recoverable after interruption, so that completed extraction does not have to be repeated.
31. As a librarian, I want primary genre and nested sub-genre navigation, so that I can browse a coherent subset of the Catalog.
32. As a librarian, I want search and sorting within the selected taxonomy view, so that I can find Books quickly.
33. As a librarian, I want title totals and physical-copy totals distinguished, so that Catalog size is not confused with inventory size.
34. As a librarian, I want large collections browsable without rendering every row at once, so that the interface remains responsive.
35. As a librarian, I want attributed metadata, category, and copy-count corrections, so that mistakes can be traced.
36. As a librarian, I want correction-created matches to combine counts atomically, so that editing a title does not leave duplicate Catalog records.
37. As a librarian, I want whole-record deletion distinguished from reducing Copies, so that removing one copy does not accidentally remove all holdings of that Book.
38. As an administrator, I want to add, rename, reorder, and remove genres and sub-genres, so that the taxonomy follows the library's needs.
39. As an administrator, I want occupied categories reassigned before deletion, so that Books never reference a missing destination.
40. As an administrator, I want taxonomy edits not to trigger catalog-wide AI processing, so that organization changes do not consume unexpected quota.
41. As an administrator, I want batches to use a consistent starting taxonomy and handle deleted categories explicitly, so that simultaneous edits cannot silently misclassify Books.
42. As an administrator, I want CSV and Excel imports, so that the existing collection can become the shared Catalog without rescanning 9,900+ Books.
43. As an administrator, I want the import to recognize side-by-side five-column tables and sheet/category context, so that the existing workbook does not require manual flattening first.
44. As an administrator, I want blank and pre-numbered ID-only rows skipped, so that spreadsheet capacity is not counted as Books.
45. As an administrator, I want source categories previewed and mapped before committing, so that inconsistent labels become usable genre/sub-genre assignments.
46. As an administrator, I want supplied Copies preserved and missing quantities explicitly approved, so that importing does not silently invent inventory.
47. As an administrator, I want duplicates, invalid rows, and conflicting classifications summarized before import, so that I can resolve consequential discrepancies.
48. As an administrator, I want chunked imports with durable checkpoints and error reports, so that interruption does not force a restart or inflate Copies.
49. As a librarian, I want filtered UTF-8 CSV export with blank missing values, so that other spreadsheet tools receive the same view I am browsing.
50. As a librarian, I want completed batch results copied or downloaded as text/Markdown, so that transcription output can be reused without another AI call.
51. As the project owner, I want one free-tier Gemini model and a project without paid billing enabled, so that the app cannot automatically upgrade or switch to a paid fallback.
52. As the project owner, I want quota exhaustion to pause processing, so that free-tier limits are visible and respected.
53. As the project owner, I want instructions for every environment variable and manual Google/Supabase setup step, so that I can configure services without sharing secrets in chat.
54. As the project owner, I want real-cover and large-Catalog measurements before deployment, so that accuracy, latency, and hosting claims have evidence.

## Implementation Decisions

### Baseline, ownership, and domain

- Continue the Next.js App Router, TypeScript, Tailwind CSS, pnpm application and approved two-level library layout. Keep demo mode available for interface review; real-service mode must never display a mock success as a persisted result.
- Complete the agreed shadcn/ui component setup using existing Radix/CVA primitives where practical. Avoid a broad visual rewrite or duplicate component system.
- The primary domain vocabulary is Catalog, Book, and Copies. A Book is identified by normalized title, author, and publisher; it is not an edition or an individually tracked physical copy.
- Use one shared library with membership roles, not private per-user catalogs. Introduce only the library ownership identifiers needed for shared access and authorization; do not build a public multi-tenant SaaS platform.
- Use stable identifiers for Books, categories, batches, staged items, import jobs, and source rows. Identifiers are internal persistence/correlation keys, not accession numbers.

### Service and persistence boundaries

- Replace local mock callbacks with authenticated application operations for Catalog query/export, staged extraction, classification/commit, correction/merge, taxonomy changes, member invitations, and import preview/commit/resume.
- Keep the application service boundary small. Prefer the existing matching/export behavior and pure helpers where correct, but make the database transaction the authority for matching and copy-count mutations.
- Validate session, library membership, role, input size, item identities, and structured payloads at server boundaries. Never trust a library ID, role, copy count, category, or AI result merely because the client supplied it.
- Database records cover library/membership, Books, primary genres/sub-genres, batch/item processing receipts, scan history, attributed Catalog changes, and import jobs/chunks/source-row receipts. Add searchable indexes and relational constraints appropriate to these records.
- A Book stores title, author, publisher, positive integer Copies, category relationships, library ownership, and internal lifecycle/audit metadata. Normalize absent optional bibliographic fields to consistent empty matching values and display/export blanks.
- Enforce one canonical matching rule at the authoritative boundary: trim and collapse whitespace, ignore case, preserve punctuation and accents, and compare the complete three-field tuple. Blank fields are exact values, never wildcards. Ensure browser previews and database behavior agree.
- Enforce matching-key uniqueness within the library and atomic copy increments. One staged-item or import-row receipt may contribute quantity only once. Receipt creation and inventory mutation must commit together, including under concurrent clients, transaction retries, and an unknown response after a successful commit.
- Correction-created merges lock and update the relevant records transactionally, combine Copies, preserve the existing target's category, attribute the change, and preserve receipt references so later retries cannot recreate the source or recount its copies.
- Whole-record deletion and quantity edits are separate operations. Show title and affected Copies before deletion; validate positive integer quantities and record actor attribution.
- Use Supabase Auth for invitation-only email/password access. Document initial Admin bootstrap; only Admins can invite/manage Staff or change taxonomy. Staff can scan and correct the Catalog. Enforce the same boundaries through database RLS, not only hidden buttons.
- All protected tables, import artifacts, and any required storage paths must be isolated by library membership/role. Service-role credentials remain server-only and cannot bypass application authorization checks on user requests.

### Two-stage processing and recovery

- Retain client image preparation at maximum 1280px longest edge, JPEG quality 0.82, original aspect ratio, with no upscaling. Images remain temporary browser Blobs/object URLs; server processing may hold request images transiently but must not persist/log cover bytes.
- An explicit start snapshots the batch membership and taxonomy identifiers. Stage 1 extracts from up to six separately labelled images; Stage 2 receives extracted text plus taxonomy, never cover images. Finish a chunk's classification and successful saves before starting the next chunk. New captures stay outside the active batch.
- Use the native Google Gen AI SDK with one server-only Gemini API key and one configured free-tier multimodal model for both stages. The previously researched Hydrogen model remains a candidate, not a guaranteed available endpoint. Verify current project/model access and image/structured-output support during setup. If unavailable, report the blocker instead of silently selecting another model.
- There is no fallback model, external search grounding, web enrichment, automatic billing activation, or paid upgrade. Start on a Google project without paid billing enabled, and explicitly verify its API tier. An API key or student subscription alone does not establish free usage or available quota.
- Choose supported low-thinking/media-resolution settings and bounded request timeouts using current SDK/model capabilities and representative-cover measurements. Do not copy the reference application's unverified timeout/fallback sequence. Record actual input/output/thinking usage when available; do not claim that smaller JPEG byte size or six-item chunking inherently guarantees lower image-token counts.
- Use structured JSON results with stable item IDs, bibliographic fields, valid status, and confidence values. Apply server-side schema validation; reject missing, duplicate, unknown, or mismatched result IDs without assigning one image's data to another Book. A non-book or unrecognizable image must not create a blank-title Book.
- Stage 1 may reconstruct obscured lettering from multimodal understanding and model knowledge. Missing author/publisher alone is not a failure; keep them blank. Do not disguise an unsupported/uncertain completion as verified data.
- Group identical new matching tuples within the chunk, check existing Books, and classify each distinct new Book once per chunk. Existing matches increment Copies while preserving their current category and avoiding unnecessary classification calls. Durable uniqueness/receipts still protect the final save against races with other staff.
- Low-confidence results below 75%, unreadable titles, invalid category output, and unresolved item-level errors enter Needs Attention; confidence is a heuristic review signal, not measured accuracy. Missing optional metadata alone does not trigger review. Keep successful items moving.
- Correcting extraction text resumes classification without another image call. Correcting a category directly saves it without AI. A retake replaces only the affected image, with explicit replacement semantics so old attempts cannot later add another copy.
- Give the UI explicit queued, extracting, categorizing, saved, Needs Attention, paused/retryable, and stopped states. Do not treat simulated delays or preset exception flags as completed error handling.
- Transient connection/service failures pause affected work and expose Retry. Respect provider retry delays, keep retry attempts bounded, and resume from the last successful stage/receipt. Quota exhaustion pauses for a later retry using the same model; it never initiates fallback or upgrade.
- Stop finishes the current chunk and saves its successes before leaving later chunks queued. Sign-out and page exits must handle in-flight responses without exposing another user's work or counting an abandoned attempt twice.
- Release successful image URLs/Blobs after confirmed saves. Retain exception images only in memory until corrected/discarded. Clearly warn that a reload loses unfinished image input and requires recapture.
- Persist only lightweight extracted text, correlation/recovery status, and identifiers locally, scoped to the current user/library and cleared or made inaccessible on sign-out. Do not cache the complete Catalog or source workbook in localStorage. Durable server receipts/checkpoints remain authoritative for deciding whether work was already saved. Recovery must reconcile with them before submitting quantity again.
- No background processing while the app is closed. Resume eligible work when the user returns; items still awaiting image extraction need recapture if their image is gone.

### Taxonomy, Catalog browsing, and output

- Seed Non-Fiction, Fiction, and Children's Books with the approved eleven legacy category blocks. Admins may add/remove primary genres as well as sub-genres; the original PRD's fixed primary genres and generic seed are superseded.
- Enforce non-empty case-insensitive unique names and at least one sub-genre per primary genre. Validate category size/hints against the classifier's supported prompt/schema limits. Keep category identifiers stable across renames and reordering.
- Rename/reorder/add operations do not trigger Catalog-wide AI reclassification. Removing occupied categories requires explicit reassignment and an atomic update. Renaming a category during a batch must not be mistaken for deleting it; a truly deleted selected destination sends the affected result to Needs Attention rather than silently selecting another category.
- Complete classification-hint editing and a clearly bounded pipeline dry-run using sample or selected extracted-text rows. Reset-to-defaults must show affected-category/reassignment consequences before applying; it cannot silently discard custom assignments. Test/reset controls do not initiate full-Catalog AI work.
- Preserve the approved genre/sub-genre navigation and detail-based corrections. Implement authenticated, paginated or virtualized Catalog queries, scoped search/sort, live matching counts, and separate Book-record versus physical-copy totals. Do not download/render the entire collection for each view.
- Index library/category navigation and text search in PostgreSQL. Validate partial-word title/author search and empty fields against realistic 9,900+ record data. Treat original performance thresholds as benchmark goals rather than guarantees.
- Export UTF-8 CSV with title, author, publisher, copies, genre, and sub_genre, using the exact active filters/search across all matching pages. Keep optional blanks and correct escaping. Exports must not treat spreadsheet formula-like bibliographic text as executable content when opened in spreadsheet tools.
- Copy Text and text/Markdown downloads use completed results without new AI calls. Present matching results consistently with Book/Copies semantics, aggregating repeated scan contributions rather than showing misleading independent one-copy Catalog rows. Preserve a separate processed-cover count where useful.
- Complete keyboard/focus/error feedback, mobile capture/navigation, wrapped taxonomy controls, horizontally scrollable narrow tables, and the PRD's light/dark presentation without breaking the approved layout.

### Legacy CSV/Excel migration

- Real file ingestion belongs to this integration spec; keep the interface prototype fixture-only until this slice is implemented. Support CSV and Excel workbook formats, including flat exports and the described three-sheet side-by-side workbook.
- Parse large inputs off the main UI thread. Validate file types/size and headers, with progress and clear malformed-file errors. Choose maintained CSV/workbook dependencies when implementing; do not introduce a second handwritten parser merely to restore the removed prototype feature.
- Read each five-column block independently: BOOK ID, BOOK TITLE, AUTHOR, PUBLISHER, COPIES. Recognize merged category banners in the first row, headers in the second, and data starting in the third. Ignore spacer columns, unused sheet dimensions, and trailing whitespace in sheet names. A CSV represents one exported sheet, not an entire workbook.
- Initial source mapping is: Non-Fiction to Biography, History & Society; Self-Help, Lifestyle & Practical; Education, Science, Arts & Literature. Children's Books to Early Children's Books; Children's Fiction; Children's Non-Fiction. Fiction to Speculative Fiction; Literary & Historical Fiction; Genre Fiction; Manga; Graphics.
- Preview exact/alias mappings and require an Admin to reconcile unmapped or conflicting labels. Parenthetical descriptions in the summary are not permission to invent finer categories for every row. Preserve existing structured categories; do not classify the whole legacy collection with Gemini.
- Skip fully blank and ID-only placeholders. A row with other book/quantity content but no title belongs in the correction/error report, not the Catalog. Treat source BOOK IDs as provenance, not globally unique accession identifiers.
- Preserve valid explicit positive integer Copies and blank optional bibliographic fields. Show the count of missing quantities, suggest default 1, and require explicit Admin approval before applying any default. Reject invalid quantities for correction/reporting; do not silently convert them to one.
- Preview distinct Books, source rows, copy totals, matches, skips, errors, and classification conflicts separately. An intentional first import combines matching valid quantities. Existing Catalog matches keep the established category; conflicting categories among new matching rows require an Admin mapping decision.
- Commit sequential default 500-row chunks, atomically updating Catalog mutations and job/chunk/source-row receipts. Import job ownership, state, totals, successful chunks, errors, and skipped counts persist server-side; the browser is not the checkpoint authority.
- Derive a stable source identity and stable per-block/per-row identities so retry/resume and reselecting the same source do not count inventory twice, including after reload or from another client. Do not use a filename or BOOK ID alone as identity. Surface previously imported sources before any new quantity-changing commit.
- Generate downloadable skipped/error reports with source sheet/block/row provenance and reasons. Keep source/report artifacts private where persistence is needed for recovery; document their retention/cleanup policy. Do not retain cover images as import artifacts.
- Validate against the actual supplied workbook/CSV before claiming full compatibility. The summary's ranges describe 10,581 possible row positions including placeholders, not a verified count of valid Books or Copies.

### Setup, operational checks, and documentation

- Provide placeholder environment examples and step-by-step instructions for obtaining every Google/Supabase value, creating/selecting projects, API enablement where required, verifying free-tier access, initial Admin setup, and supplying local/deployment variables. Keep secrets out of committed files, browser bundles, logs, and issue bodies.
- Keep provider model/configuration server-side; no ordinary Staff-facing API-key management is required. Do not silently perform account, billing, credential, or paid-service setup on the user's behalf.
- Reconcile stale design text with the approved scope: remove pending-approval/starter-only claims and the superseded generic taxonomy seed. Keep the original PRD as historical input and identify approved amendments without pretending nonexistent ADRs were written.
- Evaluate AWS deployment against actual Next.js runtime requirements and current free offerings. Document a supported deployment and service setup, then validate it before production use; no particular AWS product or cost guarantee has been chosen.

## Testing Decisions

- Use visible user journeys at the browser-to-application boundary as the primary acceptance seam. Exercise capture/staging, six-item processing, automatic saves, Needs Attention, corrections, merging, taxonomy edits, import/recovery, and filtered exports through the actual UI. Assertions should describe observable records, quantities, statuses, and downloadable content, not component structure, CSS classes, hook calls, or internal function counts.
- Retain the five existing pure-helper tests as prior art for case/whitespace normalization, punctuation/accent preservation, blank-field matching, quantity/category-preserving merges, correction-created merges, and CSV escaping. Expand or replace fixtures only when they exercise changed external behavior; do not duplicate implementations in tests.
- Add a narrow database integration seam because transaction atomicity, RLS, and concurrent clients cannot be proven by mocked browser journeys. Test unauthorized access, Admin/Staff boundaries, simultaneous scans, retry after an uncertain response, correction-created merges, category reassignment, and import receipt/checkpoint atomicity against an isolated test database.
- Stub Gemini at the provider boundary for deterministic browser/integration tests. Supply valid results, missing fields, non-book images, unreadable titles, below-threshold confidence, malformed/duplicate/missing item IDs, invalid categories, timeouts, 429 responses with retry delays, and transient 503 failures. Assert resulting user-visible states and persisted quantities, not SDK internals.
- Prove a batch larger than six traverses multiple chunks, newly captured covers wait for the next batch, Stop completes only the active chunk, and retries do not rerun completed stages or recount saved items. Prove repeated new titles within a chunk share the expected classification outcome and aggregate Copies.
- Test category rename, reorder, and deletion while processing is in flight; missing destinations must enter Needs Attention, while harmless renames preserve valid assignments. Test that correcting only a category never initiates image extraction.
- Test image preparation with known portrait/landscape inputs: longest edge at most 1280px, preserved aspect ratio, no upscaling, readable representative typography, temporary image cleanup, camera permission rejection, camera closure during permission resolution, and replacement/retake behavior. Verify mobile and keyboard use beyond a single screenshot.
- Test both legacy workbook layout and flat CSV fixtures: merged banners, eleven blocks, trailing sheet whitespace, spacer columns, ID-only placeholders, title gaps, quoted text, blank metadata, missing/invalid Copies, repeated BOOK IDs across blocks, duplicate matching tuples, and conflicting categories.
- Test import interruption after a committed chunk, lost success responses, repeated chunks, reload/resume, and selecting the same source again. Quantities must remain unchanged for previously accepted source rows. Reports must identify skipped/error rows accurately and show actual valid-row/Book/Copy totals.
- Test Catalog export across multiple result pages, all taxonomy/search combinations, blank fields, Unicode/punctuation, spreadsheet-sensitive text, and consistency between CSV and copy/text/Markdown outputs. Aggregated Book results and processed-cover totals must remain distinguishable.
- Verify secrets never appear in client bundles or logs, nonmembers cannot query Books or import artifacts, role changes affect real server permissions, and sign-out cannot expose another user's local recovery data.
- Separate controlled automated tests from live validation. Use a small labelled, permissioned cover set to measure actual Gemini extraction/classification accuracy, confidence routing, token usage, and request behavior on the selected free tier. No automated test should silently activate billing, fall back to a paid model, or burn live quota on every run.
- Benchmark search/filter latency, browser responsiveness, full import throughput, and memory on representative 9,900+ record data. Report environment, valid-row counts, errors, and timings; do not relabel the summary's sheet extents as a measured collection size.
- Run typecheck, lint, production build, and all relevant tests for each integration slice. Passing compilation and helper tests alone does not satisfy integrated acceptance.
- The primary browser seam and limited persistence seam are synthesis decisions consistent with the approved acceptance workflow. The user explicitly requested no more interview questions; no additional seam-confirmation interview is required for publishing this spec.

## Out of Scope

- Rebuilding the already approved interface wholesale, introducing unrelated routes/frameworks, or inventing a new generalized application platform.
- Public registration, OAuth, magic-link sign-in, public multi-library SaaS onboarding, circulation/loans, borrowers, accession numbers, separate editions, and individually tracked physical copies.
- PDF/Word/unstructured-document imports, the open-source distribution/five-book cap, and features exclusive to that deferred edition.
- Persistent/cloud cover galleries, retained thumbnails, browser image persistence, complete-Catalog localStorage caching, and closed-app background processing.
- Approximate/fuzzy bibliographic matching, external Google Search grounding, web enrichment/source-review workflows, and routine manual approval of successful scans.
- Multiple AI providers, fallback models, automatic paid upgrades, billing activation, or treating student subscription benefits as unlimited API entitlement.
- Guaranteed accuracy, sub-three-second AI latency, sub-ten-second migration, sub-50ms search, or free hosting without representative measurements and service verification.
- Automatic committing, pushing code, publishing a deployment, creating downstream implementation tickets, or starting implementation as part of this spec-synthesis request.

## Further Notes

- Source of truth: the original PRD v1.6 plus the user's accepted grill-with-docs decisions and approved consolidated scope. The later explicit choices supersede the PRD's five-item chunks, fixed primary genres, Unknown labels, review gates, and durable cover-image staging.
- The current working branch is prototype. Its interface changes, glossary, and design documents are uncommitted; publishing this issue does not publish or commit that working tree. Remote main/prototype may still show the earlier starter baseline. Recheck the actual checkout before implementing or splitting tickets.
- There are no ADR documents in the current repository. Durable decisions are presently in the approved design notes and scope; do not claim an ADR number or link that does not exist.
- The first audit found no unrelated routes or dependencies. Its only small scope expansion, live flat-CSV ingestion, was removed along with the handwritten parser and parser-specific test. Actual CSV/Excel ingestion is intentionally specified here as remaining integration work.
- Latest baseline verification passed typecheck, lint, production build, and five helper tests. Prior browser checks covered taxonomy navigation, simulated processing/copy merging, correction saving, mapping approval, category reassignment, repeated fixture-import blocking, filtered CSV download, and a narrow mobile viewport. They did not validate real AI, physical camera capture, cloud auth/persistence, production retries, or the actual workbook.
- External setup dependencies are the user's Google API project/key, Supabase project and initial Admin, representative book-cover test images, and original CSV/workbook. Missing access or fixtures is a concrete implementation/test blocker to report, not a reason to restart the product interview or invent data.
- The intended next workflow is to split this published spec into small vertical implementation tickets with explicit blocking dependencies. The issue is ready for agent planning/implementation subject to the external setup dependencies above.
