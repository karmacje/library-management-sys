# Product Requirements Document (PRD): Book Cover Scanner & Classifier MVP

**Document Version:** 1.6 **Date:** December 18, 2026 **Product:** Book Cover Scanner & Classifier (Web Application) **Target Stack:** Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Supabase (PostgreSQL, Auth, Storage)  
\---

## 1\. Executive Summary & Product Overview

### 1.1 Vision & Purpose

The **Book Cover Scanner & Classifier** is a lightweight, cashier-style web application built for librarians, bookstore clerks, teachers, and personal collectors to rapidly digitize physical book covers and migrate large existing book lists (\~10,000+ titles) into a searchable, structured cloud catalog. Users can capture book covers in batches using a device camera or image uploads, extract bibliographic metadata via a two-stage AI pipeline, organize books across a customizable hierarchical taxonomy under **Non-Fiction**, **Fiction**, and **Children's Books**, and export filtered results to UTF-8 CSV.

### 1.2 Target Users & Core Use Cases

* **School & Community Librarians:** Rapidly cataloging newly acquired physical donations and migrating legacy spreadsheets into standardized shelves.  
* **Independent Bookstore Clerks:** Batch-scanning incoming inventory boxes and exporting categorized stock lists.  
* **Teachers & Classroom Organizers:** Sorting classroom libraries across reading levels and subjects.  
* **Home Book Collectors:** Digitizing personal bookshelves (\~1,000–10,000+ books) with instant search and hierarchical filtering.

\---

## 2\. User Workflows & Functional Requirements

### 2.1 Capture & Local Staging Queue (Batch-First Workflow)

1. **Live Camera & Multi-File Upload:**  
* Primary scanning workspace on load with mobile-friendly webcam/rear-camera capture (`navigator.mediaDevices.getUserMedia`) and multi-file image picker/drag-and-drop (`.jpg`, `.jpeg`, `.png`, `.webp`).  
* Client-side HTML5 Canvas compression/resizing (max 1280px longest edge, WebP/JPEG quality \~0.82) prior to staging to minimize bandwidth and memory footprint.  
1. **Transient Local Staging Queue (Zustand \+ IndexedDB):**  
* Captured or uploaded cover thumbnails are staged locally in Zustand backed by IndexedDB before any AI API call is invoked.  
* Displays live item numbering (*Book 1, Book 2, ...*), thumbnail preview strip, individual delete/retake buttons, and batch size counter (e.g., 25 staged covers \= Batch 1).  
* Survives accidental page reloads until confirmed into Supabase.  
1. **Open-Source Release Mode & Five-Book Client-Side Cap (`NEXT_PUBLIC_OPEN_SOURCE_MODE`):**  
* Controlled via an explicit compile-time/runtime environment flag (`NEXT_PUBLIC_OPEN_SOURCE_MODE=true`, defaulting to `false` in the full production deployment) paired with an isolated build target/branch (`open-source` distribution profile) so the open-source edition remains strictly contained and separated from the main production application.  
* **Client-Side Staging & Pipeline Guardrail:** When `NEXT_PUBLIC_OPEN_SOURCE_MODE === "true"`, the client-side Zustand \+ IndexedDB staging queue enforces a hard maximum of **5 books** per session/queue (`MAX_OPEN_SOURCE_BOOKS = 5`), disabling additional camera captures or file drops once 5 covers are staged and displaying a clear open-source edition cap indicator.  
* **Feature Containment & Production Separation:** In open-source mode, high-scale production capabilities—including the 10,000+ row Bulk Data Import module (`/(dashboard)/import`), multi-batch queueing beyond 5 books, and production multi-tenant cloud sync configurations—are disabled or excluded at build/route-guard time, while the main production build (`NEXT_PUBLIC_OPEN_SOURCE_MODE=false`) retains unrestricted batch sizes (processed in 5-item API sub-batches) and full Supabase cloud catalog capacity.

### 2.2 Two-Stage Sequential AI Batch Pipeline

Processing is strictly separated into two sequential AI stages triggered per batch in bounded sub-batches of **5 items** to prevent timeouts, rate limits, and UI blocking:

1. **Stage 1 — Batch OCR Text Extraction (`POST /api/batch/ocr`):**  
* Triggered when the user clicks **Extract Text (OCR)** on the staged batch.  
* Sends staged images sequentially in sub-batches of **5 covers** per request with live chunk progress (*"Extracting Batch 1 of 5..."*).  
* Extracts bibliographic text visible on each cover: **Title**, **Author**, and **Publisher** (defaulting missing fields to `"Unknown"`), plus per-field confidence scores.  
* Outputs a clean **Numbered Text List** (*1\. Title — Author — Publisher*) in the workspace container before any genre categorization runs.  
1. **Optional Review, Inline Edit Gate & Post-OCR Image Purge Option:**  
* **Between Stage 1 and Stage 2, users can inspect the numbered OCR text list.**  
* **Fields below 75% confidence are highlighted in amber for quick review.**  
* **Clicking any row opens inline inputs (Enter to save, Esc to cancel) so corrected text feeds cleanly into Stage 2\.**  
* **Explicit Post-Stage 1 Image Purge / Ephemeral Mode:**  
  * **Provides a Clear / Purge Cover Images After OCR button in the post-Stage 1 review toolbar (plus an optional Auto-Purge Covers After OCR toggle) so users can treat batched cover images as purely temporary and prevent cloud storage buildup.**  
  * **When triggered (manually or automatically upon Stage 1 OCR completion), immediately purges the batch's image blobs and object URLs from client state management (Zustand \+ IndexedDB) and deletes any temporary staging objects from Supabase Storage (**`book-covers/{user_id}/temp/{batch_id}/*`**) via** `DELETE /api/batch/purge-images`**, retaining only the lightweight extracted bibliographic text list for Stage 2\.**  
  * **Stage 2 (**`POST /api/batch/classify`**) operates solely on the extracted text list and commits finalized records to Supabase PostgreSQL with** `cover_storage_path = null` **when images have been purged.**  
1. **Stage 2 — Batch Genre & Sub-Genre Categorization (`POST /api/batch/classify`):**  
* **Triggered automatically after Stage 1 or manually via Categorize Batch after review.**  
* **Processes the extracted text list sequentially in chunks of 5 books, injecting the user's active Genre & Sub-Genre Settings taxonomy and classification hints dynamically into the request payload and Zod validation schema.**  
* **Assigns each numbered book a Primary Genre, Sub-Genre, Confidence Score, and brief Classification Rationale.**  
* **Upon confirmation/completion, saves finalized records to Supabase PostgreSQL and—unless purged after Stage 1—uploads retained compressed cover thumbnails to Supabase Storage, clearing any remaining confirmed items from the transient IndexedDB staging queue.**

### 2.3 Dynamic Genre & Sub-Genre Settings

Accessible from the library header via a dedicated **Settings / Taxonomy Manager** drawer or view, organized under three fixed primary genres:

* **Default Seeded Taxonomy:**  
  * **Non-Fiction:** *Literary*, *Education*, *History*  
  * **Fiction:** *Sci-Fi*, *Speculative*, *Graphic*  
  * **Children's Books:** *Children's Non-Fiction*, *Children's Fiction*, *Early Children's Books*  
* **Taxonomy Manager Capabilities:**  
  * **Add Sub-Category:** Create custom sub-genres under any of the three primary genres with optional classification hints/keywords.  
  * **Edit Inline:** Rename sub-categories or update classification descriptions.  
  * **Remove Sub-Category:** Safely remove custom or default sub-categories; if books currently reference the deleted sub-category, prompts to reassign them or falls back automatically to the primary genre's first active sub-category with a `needs_review` flag.  
  * **Reorder:** Drag-and-drop or up/down arrow controls to set both the nested navigation tab order and AI classifier tie-breaker priority.  
* **Live Classification Pipeline Validation:**  
  * Validates changes in real time before persisting to Supabase PostgreSQL (`genres` / `sub_genres` tables):  
    * Enforces case-insensitive name uniqueness across the taxonomy.  
    * Enforces at least **1 active sub-category** per primary genre.  
    * Checks dynamic Zod schema and prompt token-budget limits for `POST /api/batch/classify`.  
    * Provides a **Test Against Pipeline** dry-run preview on sample or staged OCR rows and a **Reset to Defaults** action.

### 2.4 Bulk Data Import Module (\~10,000+ Existing Books)

Designed to migrate large existing book catalogs (e.g., 9,908+ rows across sheets and documents) without overwhelming browser memory or database connections:

1. **Multi-Format File Ingestion:**  
* Supports drag-and-drop or file picker for structured spreadsheets (`.csv`, `.xlsx`, `.xls`) via **PapaParse** / **SheetJS** and unstructured documents (`.docx`, `.pdf`, `.txt`, `.md`) via server/worker text extraction.  
1. **Unstructured Genre & Sub-Genre Structure Parsing:**  
* Automatically recognizes column headers in spreadsheets as well as nested headings, indented/bulleted lists, and delimited hierarchy paths (e.g., `Fiction > Sci-Fi`, `Non-Fiction / History`) in documents to extract normalized `(title, author, publisher, isbn, raw_genre, raw_sub_genre)` records.  
1. **Dynamic Taxonomy Validation & Mapping Wizard:**  
* Cross-checks parsed genres and sub-genres against the user's active **Genre & Sub-Genre Settings**.  
* Auto-matches exact and alias names while surfacing unrecognized labels in a pre-import reconciliation table with one-click options to:  
  * **Map to Existing Sub-Genre**  
  * **Auto-Create Custom Sub-Genre** (subject to live pipeline validation rules)  
  * **Queue Unlabeled Rows for Stage 2 AI Categorization** (`POST /api/batch/classify`)  
1. **Chunked, Batch-by-Batch Processing (\~10,000 Books):**  
* Streams validated records inside a non-blocking **Web Worker** and slices them into bounded sequential chunks (configurable **250–500 items per batch**, default **500**).  
* Sends chunks sequentially to `POST /api/books/bulk-import`, releasing memory between batches and executing each chunk inside an atomic PostgreSQL transaction with deduplication (by `isbn` or normalized `title + author`).  
* Persists chunk checkpoints in `import_jobs` for resume-on-failure, displays live progress (*Chunk X of Y — 4,500 / 9,908 books imported*), and generates a downloadable skipped/error row CSV report stored in Supabase Storage.

### 2.5 Dashboard Layout, Hierarchical Navigation & CSV Export

1. **Two-Tier Hierarchical Tab Navigation:**  
* **Primary Tabs (with live item counts):** `All Books`, `Non-Fiction`, `Fiction`, and `Children's Books`.  
* **Nested Sub-Genre Tabs:** Dynamically renders secondary sub-tabs (plus an `All [Genre]` view) reflecting the user's saved taxonomy order.  
1. **Virtualized Numbered Catalog & Sub-50ms Search:**  
* Virtualized table rendering (`@tanstack/react-virtual`) capable of smoothly scrolling 10,000+ rows without DOM lag.  
* Displays `item_number`, cover thumbnail preview, **Title**, **Author**, **Publisher**, cascading two-tier **Genre / Sub-Genre** inline dropdown badges, and **Confidence / Import Status**.  
* Keyword search bar scoped to the active primary/sub-genre tab backed by PostgreSQL `GIN` full-text and trigram indexes for **\<50ms** query latency at 10,000+ rows.  
1. **One-Click UTF-8 CSV Export:**  
* Downloads a UTF-8 `.csv` file (`item_number, title, author, publisher, genre, sub_genre, confidence_status, scanned_at`) respecting the active tab, sub-genre filter, and search query.

\---

## 3\. System Architecture & Technical Stack

### 3.1 Architecture Overview

The application follows a modern full-stack serverless/edge-ready architecture built on **Next.js (App Router)** and **Supabase**:  
`[Browser Client: Next.js App Router + Tailwind CSS + shadcn/ui]`  
  `├── Camera / File Capture ──> HTML5 Canvas Resize ──> Zustand + IndexedDB (Transient Staging)`  
  `├── Bulk Import File ───────> Web Worker Parser (500-row chunks) ──> Mapping Wizard`  
  `├── Stage 1 OCR Trigger ────> POST /api/batch/ocr (5 covers/chunk) ──> AI Vision OCR`  
  `├── Stage 2 Classify ───────> POST /api/batch/classify (5 rows/chunk) ─> AI Text Classifier`  
  `├── Bulk Import Commit ─────> POST /api/books/bulk-import (500 rows/chunk)`  
  `└── Catalog Query / Export ─> Server Components / Route Handlers ──> Virtualized Table / CSV`  
                                        `│`  
                                        `▼`  
                       `[Supabase Cloud Platform]`  
  `├── Supabase Auth (@supabase/ssr): Email/Password, OAuth, Magic Link + HTTP-only Cookie Sessions`  
  `├── Supabase PostgreSQL (Supavisor Pooler + Prisma/Drizzle ORM + RLS):`  
  `│     ├── books (composite B-tree + GIN full-text/trigram indexes)`  
  `│     ├── genres & sub_genres (dynamic per-user taxonomy & sort_order)`  
  `│     ├── scan_history (Stage 1 & Stage 2 batch audit logs)`  
  `│     └── import_jobs (chunk checkpoints & error metrics)`  
  `└── Supabase Storage (Private RLS-Protected Buckets):`  
        `├── book-covers/{user_id}/{book_id}.webp`  
        `└── import-files/{user_id}/{job_id}/ (source uploads & error CSV reports)`

### 3.2 Frontend Architecture: Next.js, Tailwind CSS & shadcn/ui

1. **Next.js (App Router) & TypeScript:**  
* **Route Structure:**  
  * `/login`, `/auth/callback`: Supabase Auth sign-in and OAuth PKCE callback handler.  
  * `/(dashboard)/scan`: Primary cashier-style scanning workspace, live camera viewfinder, transient staging strip, Stage 1 OCR numbered text list, inline edit gate, and Stage 2 categorization controls.  
  * `/(dashboard)/library`: Virtualized 10,000+ book catalog with two-tier hierarchical tabs, sub-50ms search, cascading inline genre/sub-genre editors, and CSV export.  
  * `/(dashboard)/import`: Multi-format Bulk Data Import wizard with Web Worker chunk progress and taxonomy reconciliation.  
  * `/(dashboard)/settings`: Dynamic Genre & Sub-Genre Taxonomy Manager with drag-and-drop reordering and live pipeline dry-run validator.  
* **API Route Handlers (\`app/api/**`):** Stateless, Zod-validated endpoints (`POST /api/batch/ocr`,` POST /api/batch/classify`,` DELETE /api/batch/purge-images`,` POST /api/books/bulk-import`,` GET /api/books`,` GET /api/books/export`) enforcing session verification via` @supabase/ssr\`.  
* **Client State & Workers: Zustand stores manage transient scan queues (persisted in IndexedDB via** `idb-keyval`**), active chunk progress, and optimistic UI edits; dedicated Web Workers handle CSV/XLSX/document parsing and 500-row batch chunking off the main thread.**  
* **Build & Environment Isolation (`NEXT_PUBLIC_OPEN_SOURCE_MODE`): A centralized typed feature-flag module (**`lib/config/release-mode.ts`**) reads** `process.env.NEXT_PUBLIC_OPEN_SOURCE_MODE` **(boolean, default** `false`**) to enforce** `MAX_STAGED_BOOKS = isOpenSourceMode ? 5 : Infinity` **in the Zustand staging store, conditionally gate production-only routes/UI (such as** `/(dashboard)/import`**), and keep the public open-source distribution strictly isolated from main production environment variables, Supabase credentials, and deployment pipelines.**  
1. **Tailwind CSS:**  
* Utility-first responsive styling optimized for mobile phone browsers (one-handed camera capture, bottom action bar) and desktop library views (dense, scannable catalog rows).  
* Semantic CSS custom properties (`--background`, `--foreground`, `--primary`, `--muted`, `--destructive`) supporting light/dark modes and high-contrast status indicators (amber `<75%` confidence highlights, emerald verified badges, rose retake alerts).  
1. **shadcn/ui Component System:**  
* Accessible Radix UI primitives styled with Tailwind CSS for consistent, keyboard-navigable interfaces:  
  * `Tabs`: Primary genre tabs (`All Books`, `Non-Fiction`, `Fiction`, `Children's Books`) and dynamic nested sub-genre filter tabs.  
  * `Table` \+ `@tanstack/react-virtual`: Virtualized numbered catalog rows with inline `Input` (Enter/Esc) and cascading two-tier `Select` dropdowns for Genre and Sub-Genre editing.  
  * `Dialog` & `Sheet`: Manual crop/retake modal for unreadable covers, Bulk Import Taxonomy Mapping Wizard, and mobile Settings drawer.  
  * `Progress`, `Badge`, `Toast` (`Sonner`), & `Button`: Live sub-batch progress bars (*Chunk X of Y*), confidence/status badges, and per-chunk retry triggers.

### 3.3 Backend & Data Architecture: Supabase (PostgreSQL, Auth & Storage)

1. **Supabase Auth (`@supabase/ssr`):**  
* Supports email/password, magic-link, and OAuth provider sign-in.  
* Next.js `middleware.ts` refreshes HTTP-only session cookies across Server Components, Client Components, and API Route Handlers, injecting `auth.uid()` into every database and storage request.  
1. **Supabase PostgreSQL Relational Schema & Indexing:**  
* Managed via **Prisma** or **Drizzle ORM** connecting through **Supavisor** transaction/session connection pooling for serverless concurrency.  
* **Row-Level Security (RLS):** Enabled on all tables with policies enforcing `user_id = auth.uid()` so user catalogs, custom taxonomies, scan logs, and import jobs are strictly isolated.  
* **Normalized Tables:**  
  * `genres`: `id (uuid PK)`, `user_id (uuid FK -> auth.users)`, `name (text: 'Non-Fiction' | 'Fiction' | 'Children''s Books')`, `slug (text)`, `sort_order (int)`, `created_at (timestamptz)`.  
  * `sub_genres`: `id (uuid PK)`, `user_id (uuid FK)`, `genre_id (uuid FK -> genres)`, `name (text)`, `description (text)`, `sort_order (int)`, `is_default (boolean)`, `created_at (timestamptz)`, unique constraint on `(user_id, lower(name))`.  
  * `books`: `id (uuid PK)`, `user_id (uuid FK)`, `item_number (bigint)`, `title (text)`, `author (text)`, `publisher (text)`, `isbn (text nullable)`, `genre_id (uuid FK -> genres)`, `sub_genre_id (uuid FK -> sub_genres)`, `cover_storage_path (text nullable)`, `ocr_confidence (numeric(4,3))`, `classify_confidence (numeric(4,3))`, `confidence_status (text: 'verified' | 'needs_review' | 'imported')`, `source_type (text: 'camera_scan' | 'bulk_import')`, `search_vector (tsvector generated)`, `scanned_at (timestamptz)`, `updated_at (timestamptz)`.  
  * `scan_history`: `id (uuid PK)`, `user_id (uuid FK)`, `batch_label (text)`, `total_items (int)`, `ocr_completed_count (int)`, `classify_completed_count (int)`, `failed_count (int)`, `status (text)`, `created_at (timestamptz)`.  
  * `import_jobs`: `id (uuid PK)`, `user_id (uuid FK)`, `file_name (text)`, `source_storage_path (text)`, `error_report_path (text nullable)`, `total_rows (int)`, `chunk_size (int default 500)`, `completed_chunks (int)`, `total_chunks (int)`, `inserted_count (int)`, `duplicate_skipped_count (int)`, `error_count (int)`, `status (text: 'pending' | 'processing' | 'paused' | 'completed' | 'failed')`, `created_at (timestamptz)`, `updated_at (timestamptz)`.  
* **Performance Indexes (10,000+ Scale):**  
  * Composite B-tree index `idx_books_user_taxonomy ON books (user_id, genre_id, sub_genre_id, item_number)` for instant hierarchical tab counts and filtering.  
  * `GIN` full-text search index `idx_books_search_vector ON books USING GIN (search_vector)` and `pg_trgm` GIN indexes on `title` and `author` for **\<50ms** partial-word search across 10,000+ books.  
  * Unique partial index `idx_books_user_isbn ON books (user_id, isbn) WHERE isbn IS NOT NULL` for atomic bulk-import deduplication.  
1. **Supabase Storage (Private RLS-Protected Buckets):**  
* `book-covers`: Stores temporary Stage 1 batch uploads under `{user_id}/temp/{batch_id}/{item_id}.webp` (purged immediately when the user triggers **Clear / Purge Cover Images After OCR** or enables **Auto-Purge Covers After OCR**) and confirmed retained cover thumbnails at `{user_id}/{book_id}.webp` (omitted when purged, leaving `books.cover_storage_path = null`), served via short-lived signed URLs or authenticated Next.js image proxy; RLS restricts `SELECT/INSERT/UPDATE/DELETE` to `(storage.foldername(name))[1] = auth.uid()::text`.  
* `import-files`: Stores uploaded source spreadsheets/documents and generated skipped/error row CSV reports at `{user_id}/{job_id}/...`, isolated by user folder RLS policies.  
* **IndexedDB & Ephemeral Image Boundary:** Zustand and IndexedDB serve strictly as a transient local capture staging buffer; users can explicitly purge batched image blobs and temporary Supabase Storage objects immediately after Stage 1 OCR completes so zero cover images persist in client state or cloud storage.

\---

## 4\. Error Handling, Edge Cases & Resilience

* **Low-Confidence Extraction or Classification (\<75%):** Flagged with an **amber** `Needs Review` badge and inline highlight without halting batch execution.  
* **Unreadable, Blurry, Glare, or Non-Book Shots:** Isolated per item as `Needs Retake` with a manual crop or re-capture dialog while the remaining covers in the 5-item sub-batch complete normally.  
* **Partial Network or AI API Errors:** Stage 1 (`POST /api/batch/ocr`) and Stage 2 (`POST /api/batch/classify`) persist each completed 5-item sub-batch independently; failed chunks expose a one-click **Retry Failed Chunk** action without re-running completed sub-batches.  
* **Bulk Import Interruption (\~10,000 Rows):** Each 500-row batch commits atomically and updates `import_jobs.completed_chunks`; if connectivity drops mid-import, the user can resume from the last committed chunk and download an error CSV for any malformed rows.  
* **Sub-Category Deletion Drift:** If a sub-category is deleted while books reference it, affected rows fall back cleanly to the primary genre's first active sub-category and are flagged for review.

\---

## 5\. MVP Success Metrics & Performance Targets

| Metric | Target | Measurement Criteria |
| :---- | :---- | :---- |
| **Title & Author OCR Accuracy** | **\>= 90%** | Exact or minor-punctuation match on clear cover scans in Stage 1 |
| **Hierarchical Genre/Sub-Genre Accuracy** | **\>= 88%** | Agreement with human ground truth across default and custom taxonomies |
| **Scan Sub-Batch Latency** | **\< 3.0s** | Average end-to-end response time per 5-book sub-batch (Stage 1 or Stage 2\) |
| **Batch Completion Rate** | **\> 85%** | Percentage of staged covers processed without requiring manual retake |
| **Bulk Import Throughput (10,000 Rows)** | **\< 10s** | Full Web Worker parsing \+ sequential 500-row chunked PostgreSQL ingestion |
| **Catalog Search & Tab Filter Latency** | **\< 50ms** | Query response time across 10,000+ books using composite B-tree \+ GIN indexes |

