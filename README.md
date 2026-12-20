# Library LKKS

Next.js interface prototype for book-cover scanning, classification, and a shared library catalog.

## Run locally

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:3000. No AI key, database, or account setup is required for this milestone.

## Try the prototype

1. Browse Library; select Fiction, then Speculative Fiction. Search and export the filtered CSV.
2. Open Scan books and Load 8 demo covers. Start Processing to see two sequential chunks, copy merging, a new title, and one unclear-title exception.
3. Open Needs Attention, correct the title, and save. Check Library for the updated copy count.
4. Open Import books, load the workbook fixture, approve the missing-copy default, and confirm the preview import. Reloading that fixture in the same session cannot count it twice.
5. Explore Settings: add/rename/reorder categories, reassign books before category deletion, preview staff invitations, and inspect session activity.
6. Click the account avatar for the sign-in/sign-out interface preview.

Image upload and camera capture prepare images locally at a maximum 1280px, JPEG quality 0.82. Real uploaded images receive filename-based mock results; demo covers have preset results. No OCR or classification API requests are sent.

The import preview uses fixture rows to demonstrate the workbook layout, category mapping, and explicit missing-copy approval. Real CSV/Excel file parsing is deferred to integration. Filtered CSV export remains available.

## Checks

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:browser
```

The five helper tests cover matching normalization, copy merging, missing fields, correction merging, and CSV export escaping. The deterministic Playwright journey runs the actual UI against a local server on port 3100, without credentials. It checks two scan chunks, correction, category navigation, filtered CSV contents, and fixture import approval.

Demo application operations live in `lib/demo-operations.ts`; the root coordinates their results with UI state. Camera stream ownership lives in `components/use-cover-camera.ts`. Session receipt guards remain in memory and are not durable persistence. Future integration slices replace the operations with authorized server behavior. `components.json` configures shadcn/ui to reuse the existing Radix/CVA components and shared `cn` helper; existing styling is preserved.

## Prototype boundaries

All data changes are in-memory and reset on reload. Uploaded cover blobs are temporary. AI processing, cloud persistence, authentication, invitations, durable import checkpoints, and audit records are simulated. No invitations are sent, no credentials are submitted, and no paid API is configured.

The integrated MVP will use one free-tier native Gemini model for both stages and Supabase for the authoritative shared catalog. It includes the real 9,900+ row CSV/Excel migration with retry-safe chunked commits.

See [approved scope](docs/mvp-scope.md), [design decisions](docs/design-decisions.md), [domain glossary](GLOSSARY.md), and [legacy workbook summary](docs/legacy-workbook-summary.md).
