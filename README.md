# Library LKKS

Next.js interface prototype for book-cover scanning, classification, and a shared library catalog.

## Run locally

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:3000 for the credential-free demo. Open `/catalog` (or Shared Catalog in the demo navigation) for the read-only Supabase-connected Catalog. If it is not configured, the app explains that setup is needed rather than showing sample data as a real Catalog.

See [Supabase setup](docs/supabase-setup.md) for versioned migrations, RLS, the approved taxonomy seed, first-Admin bootstrap, `.env.local` values, and live verification. The owner supplies the project and credentials; no cloud setup is performed automatically. The checked-in `.env.example` contains placeholders only.

## Try the prototype

1. Browse Library; select Fiction, then Speculative Fiction. Search and export the filtered CSV.
2. Open Scan books and Load 8 demo covers. Start Processing to see two sequential chunks, copy merging, a new title, and one unclear-title exception.
3. Open Needs Attention, correct the title, and save. Check Library for the updated copy count.
4. Choose a Demo request scenario to pause on service failure or quota. For an eight-cover batch the first chunk saves, then chunk two pauses with extracted text retained. Retry becomes available after a two-second demo delay and resumes categorization. Stop saves the active chunk; captures added while running wait for another explicit Start.
5. Load exception demo to exercise 74% confidence, an unreadable title, a non-book image, an invalid category, and a valid title with blank author/publisher. Correct text to resume categorization, choose a category to save directly, or replace/retake only the selected cover. Each cover contributes one copy; repeated results aggregate in Copy Text and text/Markdown downloads.
6. Open Import books, load the workbook fixture, approve the missing-copy default, and confirm the preview import. Reloading that fixture in the same session cannot count it twice.
7. Explore Settings: add/rename/reorder categories, reassign books before category deletion, preview staff invitations, and inspect session activity.
8. Click the account avatar for the sign-in/sign-out interface preview.

Image upload and camera capture prepare images locally at a maximum 1280px, JPEG quality 0.82. Real uploaded images receive filename-based mock results; demo covers have preset results. No OCR or classification API requests are sent.

The import preview uses fixture rows to demonstrate the workbook layout, category mapping, and explicit missing-copy approval. Real CSV/Excel file parsing is deferred to integration. Filtered CSV export remains available.

## Checks

```sh
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm exec playwright install chromium
pnpm test:browser
pnpm test:connected
```

Run build before standalone typecheck so generated Next.js route types are stable. Stop the dev server before the default browser command, or reuse the running app in PowerShell:

```powershell
$env:PLAYWRIGHT_BASE_URL = "http://127.0.0.1:3000"
pnpm test:browser
Remove-Item Env:PLAYWRIGHT_BASE_URL
```

The connected browser suite uses the latest production build on port 3110 and an isolated Auth/PostgREST HTTP fixture on port 54329. It exercises the real SDK, cookies, server membership checks, and migration SQL/RLS; it does not prove hosted Supabase configuration. `test:db` uses isolated PGlite PostgreSQL and supplies the Supabase Auth UID/role contract. No real credentials are used by either suite.

The five helper tests cover matching normalization, copy merging, missing fields, correction merging, and CSV export escaping. The Playwright journeys use the actual UI without credentials: six-item chunks, aggregation, exceptions/corrections, replacement/retake, Stop, new batch membership, service/quota retry, filtered exports, fixture import approval, browser-injected hydration attributes, mobile keyboard/navigation, light/dark presentation, and portrait/landscape/no-upscale image preparation. Camera tests supply a controlled browser media stream or permission error; physical camera quality, representative-cover readability, and real AI accuracy still need device/live validation.

Demo application operations live in `lib/demo-operations.ts`; the root coordinates their results with UI state. Batch orchestration, extracted-text pauses, and session contribution guards live in `components/use-demo-processing.ts`. Camera stream ownership lives in `components/use-cover-camera.ts`. Session receipt guards remain in memory and are not durable persistence. Future integration slices replace the operations with authorized server behavior. `components.json` configures shadcn/ui to reuse the existing Radix/CVA components and shared `cn` helper; existing styling is preserved.

## Prototype boundaries

Demo changes at `/` are in-memory and reset on reload. Uploaded cover blobs are temporary. Demo processing, authentication, invitations, import checkpoints, and audit records remain simulations. No real invitations or AI requests are sent.

At `/catalog`, email/password authentication and member-only reads use the configured Supabase project. Admins can invite Staff, cancel invitations, and remove Staff membership; see [Staff invitation setup](docs/staff-invitations.md) for the new migration, server-only email key, template, and controlled live verification. The Book Catalog remains read-only until its write slices. Protected operations validate Auth with `getUser()` and check current membership/role; database permissions independently enforce access. Responses are private/non-cacheable, tokens use HttpOnly cookies, and Catalog records/credentials are not stored in localStorage. Catalog reads need no privileged key; new-user invitation delivery uses a separate server-only secret key after Admin authorization.

The Supabase SDK/SSR versions are pinned to releases compatible with the existing Node 20 runtime. Newer SDK releases require Node 22; review runtime requirements before upgrading them.

The remaining integration will connect one free-tier native Gemini model for both stages and authorized writes to the authoritative Supabase Catalog. It includes the real 9,900+ row CSV/Excel migration with retry-safe chunked commits.

See [approved scope](docs/mvp-scope.md), [design decisions](docs/design-decisions.md), [domain glossary](GLOSSARY.md), and [legacy workbook summary](docs/legacy-workbook-summary.md).
