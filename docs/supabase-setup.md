# Supabase setup for the shared Catalog

Issue #4 adds a read-only connected Catalog at `/catalog`. `/` remains the credential-free demo. Connected mode never treats demo scans, edits, invitations, imports, or exports as real shared saves. Those operations arrive in later tickets.

No project, account, billing setting, cloud database, or real invitation is created by installing dependencies, building, or running the default tests. The owner verified #4 against an isolated hosted development project: Admin login/reload/sign-out, denied nonmember/wrong password, temporary Staff access/revocation, initial counts, and RLS on all five initial tables. Hosted email invitations in #5 require the separate [Staff setup and verification](staff-invitations.md).

## 1. Create or select an isolated development project

The owner performs this step in the [Supabase dashboard](https://supabase.com/dashboard). Use a separate empty development project, keep its database password private, and review the selected plan before creating resources. Do not apply this initial schema to an unrelated or populated production project.

In **Authentication → Sign In / Providers**, keep email/password available and turn **Allow new users to sign up** off. Keep anonymous sign-ins off. There is no public registration, OAuth, or magic-link flow in the app. Configure the appropriate site URL in **Authentication → URL Configuration**; local use is `http://localhost:3000`. Email delivery and Staff invitations are part of issue #5.

See [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration).

## 2. Apply the versioned database migration

The schema lives in `supabase/migrations/20261220000100_shared_catalog.sql`. It creates:

- One shared library and explicit Admin/Staff memberships referencing Supabase Auth users.
- Books with positive integer Copies and nonempty titles; author and publisher can remain blank.
- Stable genre/sub-genre IDs and foreign keys that keep assignments inside the library and the selected primary genre.
- The approved three primary genres and eleven sub-genres. It creates no Books, users, or automatic memberships.
- RLS on every application table, self-only membership reads, member-only Catalog reads, and a bounded invoker-rights Catalog read function. Anonymous access, self-promotion, and all application writes are denied in this slice. Later tickets introduce narrowly authorized writes.

These commands pin Supabase CLI 2.99.0 to match the checked-in v2 configuration; do not silently switch this setup to CLI v3, which changes Auth configuration names. Install/use the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started). From the repository, log in and link **only your chosen empty development project**:

```powershell
pnpm dlx supabase@2.99.0 login
pnpm dlx supabase@2.99.0 link --project-ref YOUR_PROJECT_REF
pnpm dlx supabase@2.99.0 db push --dry-run
```

Review the selected project and proposed migration, then apply it manually:

```powershell
pnpm dlx supabase@2.99.0 db push
```

This applies database changes to Supabase; it does not push Git commits. The agent has not run these commands against a remote project. Track later SQL changes as additional migration files rather than editing an already applied migration. See [database migrations](https://supabase.com/docs/guides/local-development/overview).

For local Supabase instead, install and start Docker Desktop first. Then `pnpm dlx supabase@2.99.0 start` starts the local stack. `pnpm dlx supabase@2.99.0 db reset --local` rebuilds **the disposable local database** from migrations and deletes its local data. Never use reset against a shared/production database. The checked-in local configuration disables signup and anonymous accounts. Its Auth service is at `http://127.0.0.1:54321`; use the local publishable/anon key shown by `pnpm dlx supabase@2.99.0 status`. Do not use local test fixture ports as development service values.

## 3. Bootstrap the first Admin manually

1. In the chosen project's **Authentication → Users**, create the initial email/password user with the dashboard's Add user/Create user action. Choose a private password and ensure that user's email is confirmed. Creating an Auth user alone grants no Catalog access.
2. Open `supabase/bootstrap-admin.sql.example`, replace `REPLACE_WITH_EXISTING_ADMIN_EMAIL` with that existing user's email, and run the SQL in the chosen project's SQL Editor as the database owner. Do not put a password or API key into this script. It grants the first membership, refuses a different initial Admin once one exists, and can be repeated for the same initial owner.
3. Keep the edited personal script outside Git. Do not reopen public signup to create the owner. Subsequent invitations and membership management belong to issue #5.

The library UUID seeded by the migration is `00000000-0000-4000-8000-000000000001`. The initial connected Catalog is empty; that is expected until real Book writes/import are implemented. Do not copy the demo fixture into a real collection merely to make it look populated.

## 4. Configure local environment values

```powershell
Copy-Item .env.example .env.local
```

Edit `.env.local` locally; do not paste credentials into chat. The tracked example contains placeholders only. All values are read on the server. The four values below suffice for Catalog reads; #5 adds `SUPABASE_SECRET_KEY` only for sending new-user invitations (see [Staff setup](staff-invitations.md)). No `NEXT_PUBLIC_` variables are used.

| Variable | Where to get it | Meaning |
| --- | --- | --- |
| `APP_ORIGIN` | The exact URL you open for this app | For example `http://localhost:3000`; HTTPS on deployment. Used for same-origin sign-in/sign-out checks and secure-cookie settings. |
| `SUPABASE_URL` | Project Connect dialog/API configuration | Your project's HTTPS API URL; local Supabase may use loopback HTTP. |
| `SUPABASE_PUBLISHABLE_KEY` | Project API Keys → Publishable key | Use a publishable key, or the legacy anon key for a local/legacy project. Never substitute a secret/service-role key. The app uses the member's verified session and RLS. |
| `SUPABASE_LIBRARY_ID` | The migration/bootstrap above | `00000000-0000-4000-8000-000000000001` for this single-library setup. |

See [Supabase API keys](https://supabase.com/docs/guides/api/api-keys). The project database password is needed by owner-operated CLI setup, not by the application at runtime. Keep it in your password manager/CLI prompt rather than committed files. The invitation key is server-only and must never replace the publishable key used for session/RLS operations.

Restart `pnpm dev` after editing these values. Open the **exact APP_ORIGIN** followed by `/catalog`. If you use a VS Code forwarded HTTPS address on your phone, set APP_ORIGIN to that address and restart the app; it must match the browser's Origin. The usual demo remains at `/`.

Use the same four names in a deployment's server environment settings. Do not put values in source files or client-visible build configuration. Deployment/provider selection and production rehearsal remain in issue #20. Gemini credentials are not needed for #4; their setup belongs to issue #8.

## 5. Verify the real setup

- Sign in as the bootstrapped Admin at `/catalog`; see a Connected/Admin label and the persisted taxonomy. Reload and confirm the same Catalog remains visible.
- Sign out. The table and open details must disappear immediately, and reload must return to the sign-in form. Session tokens are held in HttpOnly cookies by the Supabase SSR client; the app does not cache the Catalog or credentials in localStorage.
- In a fresh browser session, `/api/catalog` must return 401. A real Auth user without a membership must be refused. Once Staff membership exists through the authorized setup/issue #5 workflow, a separate Staff session should read the same Books and Copies.
- Removing a membership must deny the next server read. Refresh/reload or returning focus to the connected page revalidates access. Browser visibility never substitutes for database policy enforcement.
- An unexpected database/service failure must show an error/retry path, never sample Books or a mock success. Connected editing, scanning, imports, and exports are not enabled by this read-only slice.

Auth verification uses `getUser()` on each protected request rather than trusting a cookie session object. Every Catalog request also checks membership, and the database function retains caller RLS. Cookie refreshes are written in Route Handlers before their response; there is no protected Server Component render needing a proxy refresh. Responses carrying session/data are private and non-cacheable. This follows the [Supabase server-side client guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client).

## Automated checks and their limits

```powershell
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm test:browser
pnpm test:connected
```

The default browser suite runs without credentials. Stop `pnpm dev` first or use the README's `PLAYWRIGHT_BASE_URL` setting to reuse a local unconfigured server.

`test:db` applies the actual migration to isolated PGlite PostgreSQL and checks real grants/RLS, seeds, membership revocation, and shared reads. The harness supplies only the Supabase-owned Auth role/UID contract. It is not a Docker/hosted Supabase test or a concurrency benchmark.

`test:connected` uses the latest production build on port 3110 and a test-only HTTP provider on loopback port 54329. It exercises the real Supabase SDK, cookie flow, route authorization, and SQL/RLS. The provider supplies controlled Auth/PostgREST HTTP responses; it never provisions cloud users, consumes real credentials, or contacts a hosted project. Fixture Books/accounts stay in test code, outside production migrations. Keep both ports free. Rebuild before running this suite after application changes.

The owner completed the initial #4 hosted Auth/bootstrap/Catalog/revocation checks described above. New #5 migration compatibility, invitation template, real email delivery, and recipient acceptance still require controlled live verification; see [Staff invitations](staff-invitations.md). Fixture success does not establish hosted email behavior.
