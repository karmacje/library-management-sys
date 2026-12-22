# Remaining MVP: approved vertical slices

Status: approved breakdown published as GitHub sub-issues #2–#20 of spec #1, with ready-for-agent labels and verified native blocking dependencies. See [the published issue mapping](tickets-index.md). Implementation has not started.

Parent: [Spec #1: complete the shared Catalog, Gemini pipeline, and legacy import MVP](https://github.com/karmacje/library-management-sys/issues/1).

T-numbers below are draft identifiers, not GitHub issue numbers. On publication, create one ready-for-agent sub-issue per ticket, link native blocking dependencies, and leave the parent body and status unchanged. Each slice includes its required persistence, application operations, interface changes, and behavioral tests; no standalone schema/API/UI layer tickets are needed.

The prototype baseline and design documents accompany this approved plan. Recheck the checkout before implementation; the spec's original publication described an earlier uncommitted baseline. The user authorized a checkpoint commit and push titled "Prototype MVP core" when pausing work. Publishing tickets, deploying, and activating paid services are not part of that checkpoint request.

## T01: Establish a verified prototype integration seam

**What to build:** Preserve the currently demoable Catalog, scanning, corrections, fixture import, and taxonomy while separating their orchestration enough to replace mock operations with real services in later slices.

**Blocked by:** None (can start immediately).

- [ ] Existing demo journeys remain behaviorally unchanged, including six-item chunks, copy merging, category navigation, corrections, and fixture import approval.
- [ ] Keep one small application-operation boundary; move unrelated screen and capture responsibilities out of the oversized root component only where needed. Do not create a general plugin/repository framework.
- [ ] Adopt the agreed shadcn/ui setup by reusing current primitives without a visual rewrite or duplicate component system.
- [ ] Reconcile stale approval/starter/taxonomy-seed statements with the accepted scope; do not invent ADRs.
- [ ] Retain five domain/export tests and add a deterministic browser smoke journey at the UI boundary. Typecheck, lint, build, and tests pass without credentials.

## T02: Complete the demo processing and exception journey

**What to build:** Let a librarian demonstrate normal processing, confidence exceptions, retakes, transient failure, quota pause, and retry without using a real API.

**Blocked by:** T01.

- [ ] Simulated batches larger than six show extraction, categorization, automatic saves, and an accurate processed-cover count; existing matches preserve classification.
- [ ] Provide explicit below-75%-confidence, unreadable-title/non-book, service-failure, and quota scenarios with Needs Attention or paused/Retry states. Optional missing metadata alone is not an error.
- [ ] Retake/replace affects only the selected item; corrected text resumes simulated classification without another image extraction; direct category correction makes no AI call.
- [ ] Stop completes the current chunk; new captures wait for the next start; retry cannot recount saved items.
- [ ] Copy Text and text/Markdown downloads aggregate matching Book contributions consistently with Copies, distinct from total processed covers.
- [ ] Camera permission/rejection, image compression and cleanup, keyboard use, light/dark presentation, and narrow-screen capture/navigation are exercised without exposing real credentials or pretending cloud persistence exists.

## T03: Sign in and read a real shared Catalog

**What to build:** An initially bootstrapped Admin can sign in and view a Supabase-backed shared Catalog with the approved taxonomy instead of session-only data.

**Blocked by:** T01.

- [ ] Document Supabase environment values and manual first-Admin bootstrap; keep placeholders tracked and secrets server-only.
- [ ] Provide invitation-only email/password session handling, sign-out, membership authorization, and a clear distinction between demo and connected mode. There is no public registration/OAuth/magic-link feature.
- [ ] Persist the shared library, membership, Books, and stable genre/sub-genre identifiers; seed the three primary genres and eleven approved category groups.
- [ ] Signed-in members can read the same initial Catalog after reload; unauthenticated/nonmember requests cannot read it. Database RLS and server checks agree.
- [ ] Add browser sign-in/read/sign-out tests and isolated-database membership tests; no cloud account is silently created on behalf of the user.

## T04: Invite Staff and enforce real membership roles

**What to build:** An Admin invites Staff into the existing library, and the recipient can accept access and use the shared workspace with Staff permissions.

**Blocked by:** T03.

- [ ] Complete the real invitation/acceptance workflow with clear pending/success/error states; demo invitations remain explicitly unsent simulations.
- [ ] Staff can scan/edit the Catalog; only Admins manage membership and taxonomy. Enforce permissions on server operations and through RLS, not only navigation visibility.
- [ ] Membership changes and sign-out prevent stale sessions or locally recovered work from exposing another user's/library's data.
- [ ] Integration and browser tests cover authorized invitation, acceptance, rejected Staff administration attempts, and access changes. Use isolated test recipients; do not send real invitations without user authorization during testing.

## T05: Save, correct, and merge real Book quantities atomically

**What to build:** Staff can save a scanned contribution and correct shared Book records without duplicate inventory from retries or concurrent work.

**Blocked by:** T03.

- [ ] Use one authoritative title/author/publisher matching rule: trim/collapse spaces, ignore case, preserve punctuation/accents, and treat blanks as exact values, never wildcards.
- [ ] Atomically upsert Book quantities and unique contribution receipts. A receipt contributes only once, including simultaneous clients or a lost response after a successful commit.
- [ ] Expose the operation through a narrow sample-contribution path in the connected capture journey so this slice is verifiable before Gemini is connected; label that fixture input explicitly.
- [ ] Metadata/category/positive-integer Copies corrections persist across reload with attributed history. Correction-created matches atomically combine Copies and preserve the existing target category.
- [ ] Whole-record deletion requires title/quantity confirmation and is separate from a quantity edit. Receipts remain safe after correction, merge, or deletion.
- [ ] Database concurrency/rollback/retry tests and browser correction journeys verify actual resulting quantities and authorization.

## T06: Manage a persistent taxonomy with safe reassignment

**What to build:** Admin category edits immediately update shared navigation and linked Books without silently reclassifying the Catalog.

**Blocked by:** T03.

- [ ] Add, rename, reorder, and remove primary genres and sub-genres through authenticated operations and the existing settings interface.
- [ ] Validate names case-insensitively and preserve at least one sub-genre per primary genre; identifiers remain stable across renames/reordering.
- [ ] Occupied-category deletion requires a replacement and commits reassignment atomically; harmless renames preserve assignments and cannot be mistaken for deletion.
- [ ] Staff administration attempts fail server-side and through RLS; category reads remain available to authorized library members.
- [ ] Browser/database tests verify persistence, navigation updates, uniqueness, reassignment, and permissions without any AI calls.

## T07: Extract real cover text with one free-tier Gemini model

**What to build:** Staff stage local covers, explicitly start extraction, and see actual structured bibliographic results or item-level errors from Gemini.

**Blocked by:** T02, T03.

- [ ] Document manual Google AI Studio/project/key setup and verification of free-tier status without paid billing. Student app access does not substitute for API entitlement verification.
- [ ] Use one server-only key and one native multimodal model; verify image/structured-output support and current project availability. No fallback, grounding, billing activation, or automatic model replacement.
- [ ] Submit at most six prepared, separately identified images per authenticated extraction request, with bounded input size, timeout, supported thinking/media resolution, and token usage recording.
- [ ] Validate result identities, fields, confidence, and status; isolate malformed, non-book, unreadable, or low-confidence results. Optional author/publisher gaps remain blank.
- [ ] Extraction can interpret obscured typography with model knowledge but cannot treat an unresolved result as verified. Results are not falsely labelled Catalog saves until the commit slice is connected.
- [ ] No cover bytes are persisted or logged; deterministic provider-stub tests exercise success, malformed IDs, timeouts, 429 retry delay, and 503 errors. Live access is a separately reported setup dependency.

## T08: Auto-classify and save each six-item scan chunk

**What to build:** A real batch runs cover extraction, text-only classification, and automatic shared Catalog saving chunk by chunk.

**Blocked by:** T05, T06, T07.

- [ ] Stage 2 uses the same configured Gemini model and extracted text plus a taxonomy snapshot, never images; validate all returned category IDs/confidence/results server-side.
- [ ] Group identical new Books within a chunk, classify each distinct new tuple once, and skip classification for existing matches while incrementing their Copies.
- [ ] Complete a chunk's two stages and successful saves before the next chunk; freeze batch membership and queue newly captured covers for the next start.
- [ ] Successful items persist automatically through contribution receipts; exceptions enter Needs Attention without discarding successful items.
- [ ] Stable category identifiers preserve in-flight renames; deleted destinations require attention rather than silent fallback.
- [ ] End-to-end tests with stubbed Gemini verify a multi-chunk batch, new and existing matches, taxonomy races, counts, and image cleanup; database tests verify retry/concurrency safety.

## T09: Pause, stop, and recover real scan batches safely

**What to build:** Staff recover interrupted processing from the last completed stage without losing saved quantities or exceeding free-tier limits.

**Blocked by:** T08.

- [ ] Persist batch/item stage receipts and use explicit paused/retryable/stopped states for network failures, provider timeouts/service errors, and quota exhaustion.
- [ ] Respect supplied retry delays and bounded retries using the same model. Never upgrade billing or switch models.
- [ ] Stop finishes the current chunk; repeated retries, late responses, and lost commit responses do not recount saved items or repeat completed AI stages unnecessarily.
- [ ] Recover lightweight text/IDs/status scoped to user/library, reconcile with server receipts before resubmission, and clear/isolate recovery on sign-out. Do not cache the whole Catalog or images.
- [ ] Reload requires recapture for work still needing lost images; eligible text-only work resumes when the user returns. No closed-app background processing.
- [ ] Browser/database tests cover reload, sign-out, uncertain commit responses, fresh clients, and retry timing without live quota consumption.

## T10: Resolve real Needs Attention items and retake covers

**What to build:** Staff correct only failed extraction/classification items and return them to the automatic save flow.

**Blocked by:** T08.

- [ ] Preserve recognized text and show the actual uncertain fields/reason rather than blanking every title indiscriminately. Missing optional metadata alone is not an exception.
- [ ] Corrected extraction text proceeds to classification without repeating image extraction; successful correction saves through the same contribution receipt.
- [ ] A category correction persists without an AI request. Matching existing Books preserve their established classification.
- [ ] Retake/replace isolates the affected item's generation, cancels/supersedes old attempts, and prevents a late old result from adding another copy. Images stay in memory only until save/discard/reload.
- [ ] Browser/database tests cover corrections, replacement, concurrent/late results, direct category editing, and quantity/category consistency.

## T11: Search and export the full shared Catalog

**What to build:** Staff browse, filter, search, sort, and export real Books across the complete collection instead of only the visible sample page.

**Blocked by:** T03.

- [ ] Use authenticated paginated or virtualized queries with indexed library/category/text filtering and approved two-tier navigation; do not fetch/render every record on each view.
- [ ] Show correct Book-record and physical-copy totals for the selected view, including optional blanks and custom categories.
- [ ] UTF-8 CSV includes the six approved columns and every filtered result across pages, with correct escaping and safe spreadsheet-sensitive text handling.
- [ ] Preserve mobile readability and accessible search/navigation; no placeholder-only fields are exported as Unknown.
- [ ] Browser/database tests verify filters, partial-word search, stable pagination/sorting, multiple-page exports, Unicode/blanks, and unauthorized queries.

## T12: Preview real CSV files with explicit mapping and quantity approval

**What to build:** An Admin selects a CSV and receives a responsive, accurate pre-import review without changing inventory yet.

**Blocked by:** T03.

- [ ] Use a maintained parser off the main UI thread for flat and exported side-by-side CSV layouts; validate file size/type/headers and report malformed inputs with source-row provenance.
- [ ] Reuse the approved preview UI to map source categories to active taxonomy, keeping source and destination identities distinct. Known categories require no AI calls.
- [ ] Skip blank/ID-only placeholders; report missing-title content and invalid quantities. Preserve optional blanks and valid explicit Copies.
- [ ] Preview valid rows, distinct Books, quantities, existing matches, skips/errors, and conflicting new categories. Require explicit approval for a suggested missing-copy default of 1.
- [ ] No Catalog commit happens in this slice. Browser tests verify real file input, worker responsiveness, mapping/conflicts, missing-copy approval, and corrected-input reload.

## T13: Preview the real three-sheet Excel workbook

**What to build:** An Admin opens XLSX/XLS and gets the same review flow while preserving the existing workbook's side-by-side organization.

**Blocked by:** T12.

- [ ] Parse workbook formats off the main thread with a maintained dependency and reuse the CSV preview's normalized import contract.
- [ ] Recognize merged category banners, two header rows, independent five-column blocks, blank spacer columns, trailing sheet whitespace, and all eleven approved category groups.
- [ ] Source identities include sheet/block/row; repeated BOOK IDs across blocks are provenance, not uniqueness keys.
- [ ] Handle pre-numbered empty rows and missing publishers/Copies using the same approved review rules. Report actual valid rows/Books/Copies, not 10,581 possible sheet positions.
- [ ] Browser/fixture tests cover the described layout. Original workbook access is required before claiming compatibility; missing source data is a verification blocker, not permission to invent records.

## T14: Commit a reviewed import as an atomic Catalog update

**What to build:** An Admin confirms reviewed CSV rows and sees real Books and Copies appear in the shared Catalog without repeated quantity contributions.

**Blocked by:** T05, T12.

- [ ] Enforce Admin membership and reviewed mapping/quantity decisions server-side, not just in the preview UI.
- [ ] Commit sequential default 500-row chunks with stable source/job/chunk/row identities; each chunk atomically updates Books, contribution receipts, and progress.
- [ ] Combine matching valid quantities, preserve an existing category, and block unresolved classification conflicts among new matching rows. Reuse canonical matching and quantity rules.
- [ ] Show truthful progress and final valid-row/Book/Copy totals; no Gemini calls are made for already mapped structured rows.
- [ ] Database/browser tests verify first import, duplicate rows, chunk rollback, permission rejection, and a repeated chunk after an uncertain response without recounting inventory.

## T15: Resume imports and prevent repeat-source inflation

**What to build:** Admins resume interrupted CSV/Excel jobs and download accurate reports without reimporting already accepted quantities.

**Blocked by:** T13, T14.

- [ ] Persist resumable job/chunk/source-row checkpoints and distinguish processing, paused, completed, and failed states across reloads and clients.
- [ ] Stable source identity is not a filename or BOOK ID alone. Surface previously accepted sources and avoid counting their rows again when reselected or retried.
- [ ] Resume incomplete work without replaying committed quantities, including failures between database commit and browser acknowledgment.
- [ ] Provide skipped/error CSV reports with sheet/block/row reasons; keep any required source/report artifacts private and document cleanup/retention.
- [ ] Browser/database tests cover CSV and workbook interruption, client changes, identical-file reselection, reports, source access control, and valid final inventory totals.

## T16: Test classification hints and reset taxonomy safely

**What to build:** Admins refine classification guidance and test or reset categories without reclassifying or damaging the entire Catalog.

**Blocked by:** T08.

- [ ] Persist editable hints/descriptions and validate the effective taxonomy against supported prompt/schema size limits.
- [ ] Offer a clearly bounded classification dry-run on sample or selected extracted-text rows through the same single-model classification operation; display results without Catalog mutations.
- [ ] Respect free-tier failure/quota behavior, never introduce a fallback, and never reprocess the whole Catalog implicitly.
- [ ] Reset preview exposes removal/reassignment consequences for custom/occupied categories and preserves valid Book assignments when applied.
- [ ] Browser/database/provider-stub tests verify hints influence the request contract, dry-run isolation, reset reassignment, and Admin-only access.

## T17: Validate Gemini accuracy and free-tier operating settings

**What to build:** The owner can run a bounded real-cover evaluation and see evidence for the chosen model/settings before relying on automatic processing.

**Blocked by:** T09, T10.

- [ ] Confirm actual single-model access and unpaid API tier, then evaluate an explicitly bounded labelled cover set, including decorative/obscured text and missing metadata.
- [ ] Report extraction/classification accuracy, confidence-routing outcomes, latency, and actual token usage; select supported image resolution/thinking/timeouts from evidence.
- [ ] Verify no fallback, paid upgrade, or secret exposure and explain free-tier limitations; never trigger live evaluations in the default automated suite.
- [ ] Provide precise manual setup and reproduction instructions. Missing key/project/test images remains an external blocker; do not claim successful validation without them.

## T18: Rehearse the 9,900+ Book migration and Catalog performance

**What to build:** Admins can verify the real legacy migration and library responsiveness before accepting the imported collection.

**Blocked by:** T11, T15.

- [ ] Use the actual source when available and a representative large fixture otherwise, clearly identifying which was tested. Reconcile source rows, skipped/errors, distinct Books, and physical Copies.
- [ ] Demonstrate interrupted/resumed import and repeat-source protection without inventory inflation on 9,900+ records; use bounded memory and keep the UI responsive.
- [ ] Measure import throughput, search/filter latency, paginated browsing, and full filtered exports with environment/data counts recorded.
- [ ] Treat PRD performance thresholds as measured goals, not guarantees. Actual workbook verification remains blocked until the original source is available.
- [ ] Record a reproducible acceptance report and remaining data-quality exceptions rather than silently guessing missing quantities or finer categories.

## T19: Rehearse deployment and complete owner setup guidance

**What to build:** The owner has a verified production-build setup and a concrete AWS-compatible deployment plan grounded in the implemented runtime.

**Blocked by:** T04, T16, T17, T18.

- [ ] Document every Google/Supabase/local/deployment environment value, credential source, initial Admin step, project/API requirement, and free-tier verification; keep secrets out of the repository, browser bundles, and logs.
- [ ] Evaluate current AWS hosting options against actual Next.js requirements and document the selected supported approach and limits without promising free hosting.
- [ ] Rehearse production-mode sign-in, scanning, Needs Attention, permissions, import/resume, and exports in an isolated deployment/test environment when access is authorized and available.
- [ ] Run typecheck, lint, build, all relevant automated tests, and access-control/secret-leak checks; report external access blockers explicitly.
- [ ] Do not activate billing, create paid resources, publish a deployment, or push code without separate authorization. A documented, reviewable deployment result is the handoff boundary.

## Frontier and dependency checks

- Initial frontier: T01 only, so prefactoring happens before feature implementation.
- After T01: T02 and T03 can proceed independently.
- After T03: Staff invitations, atomic Catalog writes, persistent taxonomy, search/export, and CSV preview are independent slices; none waits for Gemini unnecessarily.
- Excel preview does not wait for Catalog writes. CSV commit does not wait for Excel parsing. Durable CSV/Excel resume waits for both routes to exist.
- Real scan corrections and recovery share the completed automatic scan path but do not block each other.
- Final live verification/deployment depends on the relevant completed journeys and externally supplied credentials/source data, not on mock success.
- There are no cycles. Blockers listed above are prerequisite tickets, not a mandate for serial execution of unrelated work.
