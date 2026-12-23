# VetPulse

**Phase 1 launch status — NO-GO.** M17 and M18 have open acceptance gates. No release has been published. See the [QA decision](docs/16-RELEASE-READINESS.md), [deployment plan](docs/09-DEPLOYMENT.md), [UAT register](docs/17-UAT-TEST-PLAN.md), [launch checklist](docs/18-PRODUCTION-LAUNCH-CHECKLIST.md), [operations](docs/19-OPERATIONS-RUNBOOK.md), [disaster recovery](docs/20-DISASTER-RECOVERY.md), [role guides](docs/21-USER-GUIDE.md), [Phase 2 proposal](docs/22-PHASE-2-ROADMAP.md) and [draft v1.0.0 notes](docs/23-RELEASE-NOTES-v1.0.0.md).

Use a separate Supabase project per hosted environment. A build without public configuration is suitable only for UI tests. Run `node --test scripts/hosting-smoke.test.mjs` for the simulated deployment checks. The manual GitHub workflow builds environment-specific frontend assets and requires a reviewed main revision. It does not deploy database migrations or create accounts.

Multi-tenant veterinary hospital management SaaS platform. M00 provides a branded welcome screen. Choose **Personalize** to try a temporary greeting. Refreshing clears it. No account, backend or environment variables are required.

## Local development

Use Node.js 24 and pnpm 11.25.0 (pinned in package.json). From the repository root run

```sh
pnpm install
pnpm dev
```

Open the address Vite prints, normally http://localhost:5173. See [.env.example](.env.example) for environment guidance. Never put secrets in Vite variables.

## Validation

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm format:check
pnpm typecheck
pnpm build
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
```

The build runs strict TypeScript checks and produces apps/web/dist. Vitest checks validation. Playwright starts a production preview on port 4173 and checks keyboard navigation, form behavior and narrow layouts. Build before running browser tests. When downloads are blocked, skip the browser install and set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to a compatible binary. The configuration also detects /usr/bin/chromium if the bundled browser is absent.

Use pnpm format to apply Prettier. GitHub Actions validates pushes and pull requests.

## Workspace

- apps/web — Vite, React Router, TanStack Query and React Hook Form.
- packages/ui — Tailwind CSS tokens, shadcn/ui configuration and Button.
- packages/validation — shared Zod schemas.
- packages/types — reserved shared contracts.
- packages/api-client — typed Supabase client factory and public configuration validation.

See [project guidance](AGENTS.md), [milestones](TASKS.md) and [product requirements](docs/01-PRODUCT-REQUIREMENTS.md).

## Design system

Run `pnpm dev` and visit `/design-system` for the [M01 component and layout showcase](docs/06-DESIGN-SYSTEM.md). This route is development-only. The browser suite requires free ports 4173 and 5199.

## Supabase foundation

The workspace pins the Supabase CLI in the root package and the JavaScript SDK in `@vetpulse/api-client`. Run all commands from the repository root. No global CLI, cloud login or project link is needed for local development. The welcome page and design library still run with both settings absent.

### Start locally

1. Install Docker with Compose support, start the daemon, then run `pnpm install --frozen-lockfile` and `pnpm supabase --version`.
2. Run `pnpm supabase start`. The first run downloads container images. Keep the terminal output private. The CLI can display privileged credentials alongside public settings.
3. Copy `.env.example` to `.env.development.local` if that file does not exist. Use the local API origin and **publishable** key from `pnpm supabase status`. Do not copy the entire output. The default API is http://127.0.0.1:54321 and Studio is on port 54323.
4. Run `pnpm dev` and restart Vite after any environment change. The local site URL is http://localhost:5173. Run `pnpm supabase stop` when finished.

### Public configuration

Vite reads mode-specific files at the **repository root**. Keep deployment settings separate and avoid global overrides or shared .env.local values. Shell variables take precedence over files.

| Mode        | Copy from               | Ignored destination    | Command            |
| ----------- | ----------------------- | ---------------------- | ------------------ |
| Development | .env.example            | .env.development.local | pnpm dev           |
| Staging     | .env.staging.example    | .env.staging.local     | pnpm build:staging |
| Production  | .env.production.example | .env.production.local  | pnpm build         |

Use separate hosted projects and inject each project's HTTPS origin as `VITE_SUPABASE_URL` and its matching `sb_publishable_` key as `VITE_SUPABASE_PUBLISHABLE_KEY` at build time. These values are public. Never put passwords, tokens, private keys or service-role credentials in frontend configuration. A partial or malformed pair fails validation. A build with neither setting is UI-only and does not validate a hosted connection.

Use `getSupabase()` from `apps/web/src/supabase.ts` when a feature needs the SDK. It creates a typed client on first use, reuses it, and fails clearly if unconfigured. The shared package accepts explicit settings without depending on Vite. Client validation does not replace backend RLS.

### Local database types

Run `pnpm db:types` against a running local stack, then `pnpm format` and `pnpm typecheck`. CLI v3 reads the local public schema by default. Review the diff in `packages/api-client/src/database.types.ts` before committing. A failed generation leaves the previous file intact. No remote project is required. Keep future reviewed migrations, Edge Functions and database tests in `supabase/migrations`, `supabase/functions` and `supabase/tests` respectively.

For a smaller local stack, omit optional services when working on the public schema and SDK. Run this instead of the full start command on a stopped stack.

```sh
pnpm supabase start -x studio,logflare,vector,edge-runtime,storage-api,imgproxy,realtime,mailpit,supavisor
```

Studio, Storage, Realtime, Edge Functions and local email previews are unavailable in this mode.

**Storage troubleshooting.** Check `docker info` for the storage driver and verify available space before the first start. Docker VFS copies each image layer. In the cloud workspace, even the reduced startup approached the 63 GB disk limit while unpacking PostgreSQL. Use a host with adequate space or a supported copy-on-write driver. M02 database-only validation used a local single-layer copy of the official Supabase PostgreSQL image to avoid that overhead.

## M02 local database

Use a disposable development checkout with Docker running. From the repository root run the following commands. **The reset replaces the local VetPulse database**, including any earlier local data. Do not pass remote flags or run against shared data.

```sh
pnpm supabase db start
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm typecheck
```

CLI v3 targets the local stack by default. Use database-only startup instead of full startup for SQL tests. If the stack is already running, skip the start step. The test command uses the local Docker container named `supabase_db_vetpulse` and psql with stop-on-error. The suite changes roles, simulates JWT subjects and rolls back test mutations. It does not sign users in or upload files over HTTP.

Automatic seeding is disabled. Only the explicit local reset script opts into `supabase/local/seed.sql`. It creates synthetic Auth rows without passwords, a platform administrator, two demo clinics with different trial states, six staff members, monthly and yearly plans and pending terms. Do not deploy the fixtures or include them in migrations. See [security boundaries](docs/05-SECURITY-RBAC.md) and [assumptions](docs/07-BUSINESS-RULES.md).

## M03 authentication

Run a local Supabase stack with Auth, Kong, PostgREST, Mailpit and PostgreSQL. Database-only startup cannot serve login. When switching from database-only mode, use `pnpm supabase stop` without the data deletion flag before starting the stack. With a stopped stack, run

```sh
pnpm supabase start -x studio,logflare,vector,edge-runtime,imgproxy,realtime,supavisor,storage-api
pnpm supabase migration up
pnpm dev
```

Use the public development configuration above and open `http://localhost:5173/login`. CLI v3 targets local migrations by default. Keep the site URL and allowed recovery redirects aligned with the web origin. Do not expose the local inbox or copy its links into logs.

1. A trusted administrator sends an invitation through Supabase Auth's administrative invite operation. There is no public sign-up. Passwordless SQL fixtures cannot be used as staff login credentials.
2. The invitation trigger creates an unprivileged profile. A verified recipient can now accept a pending hospital assignment at sign-in. Platform grants require separate trusted provisioning. A Super Admin can assign the first administrator when onboarding an existing profile. No role comes from invitation metadata.
3. Open the invitation in the local Mailpit inbox on port 54324. Set a password, then sign in. Use **Forgot password?** to test recovery. The application supports the custom templates under `supabase/templates` and default Supabase invitation and recovery redirects.
4. Verify the destination and current hospital. Switch hospitals or sign out through the user menu. Account and entitlement changes are checked on the backend for each operation. Visible status refreshes on window focus and every 30 seconds in an active tab.

Before any future hosted use, disable public sign-up, configure approved HTTPS site and redirect URLs, review the templates and configure private email delivery separately. No hosted settings are changed by this milestone.

## Super Admin portal

With local Supabase running, apply pending local migrations with `DO_NOT_TRACK=1 pnpm supabase migration up` and run `pnpm db:test`. Start the web app with `pnpm dev`. Sign in with an enabled Super Admin account and open `/platform/dashboard`. Use Hospitals to search, sort, filter and inspect individual hospitals.

Users, audit logs and settings remain placeholders. See [reporting definitions](docs/07-BUSINESS-RULES.md) for how to interpret totals.

## M06 manual billing

Start the full local stack including Storage and Edge Runtime. The reduced stacks above only support database checks. Run `DO_NOT_TRACK=1 pnpm supabase migration up` locally and serve the functions with `pnpm supabase functions serve`. Keep JWT verification enabled. The function uses runtime-provided Supabase credentials. Never put privileged values in web environment files.

1. As Super Admin, open `/platform/plans` and create separate named monthly and yearly options with approved prices, currencies and transfer instructions. Enable availability. Existing unpriced fixtures stay inactive.
2. At `/platform/subscriptions`, inspect trial and subscription dates. To extend a trial choose a later local date and time.
3. As a hospital administrator, visit `/clinic/subscription`, choose an interval, follow the instructions and submit a private PDF, JPEG or PNG up to 10 MiB. An interrupted upload can be completed from payment history after reloading.
4. As a different Super Admin, open `/platform/payments`. Search by hospital, plan or payment ID. Download and inspect evidence, reconcile against the actual transfer and check for previous submissions before approving. Reject discrepancies with a reason. No gateway or automatic debit is used.

Run `pnpm db:test` with the local fixtures, then `pnpm test`, `pnpm build`, `pnpm lint` and `pnpm test:e2e`. Browser tests intercept API calls. Repeat the workflow above on a full stack with synthetic files and separate authenticated accounts before release.

## M07 hospital dashboard

Apply local migrations with `DO_NOT_TRACK=1 pnpm supabase migration up`. Open `/clinic/dashboard` with a hospital administrator or veterinarian session. For custom branding a trusted operator can upload a PNG up to 2 MiB to the private `hospital-logos` bucket at `<clinic UUID>/logo.png`. Use Supabase Storage with Storage enabled. Initials appear when a logo is missing or cannot load. No client logo upload or staff provisioning is included.

Run `pnpm db:test` against local fixtures, then `pnpm test`, `pnpm build` and `pnpm test:e2e`. Check the administrator subscription link and activity feed, the restricted veterinarian view, and the read-only banner after expiry. Unavailable metrics show “Coming soon”. No clinical or messaging statistics are synthesized.

## M08 staff management

Use a full local stack with Auth, Mailpit and Edge Runtime. The M03 reduced stack excludes Edge Runtime. Apply pending local migrations with `DO_NOT_TRACK=1 pnpm supabase migration up`, then run `pnpm supabase functions serve staff` with JWT verification enabled. The function reads runtime-only Supabase credentials. Keep public registration disabled. Use the configured site URL and the invite and magic link templates in `supabase/templates`. Restart the local stack to pick up template configuration changes.

1. As an active hospital administrator, open `/clinic/staff`. Invite a synthetic address and choose a hospital role. The dashboard shortcut opens the same form.
2. Inspect the local Mailpit inbox. New users set their password and sign in. Existing users sign in with their current credentials. Review the hospital and role on `/login` and choose **Join**. Multiple memberships may require hospital selection.
3. Confirm the workspace, then check role changes, deactivation and reactivation using a separate administrator session. Expired hospitals retain directory reads. Deactivation preserves other hospital memberships.
4. If delivery fails, use **Resend invitation** on the pending row after the Auth rate limit clears. Cancel an incorrect invitation before inviting the corrected address. Cancellation removes the hospital offer only.

Use `pnpm db:test`, `pnpm test`, `pnpm build`, `pnpm lint` and `pnpm test:e2e` for regression checks. Configure approved SMTP, templates, site URL, redirect allowlist and Edge deployment separately before hosted use.

## M09 pet and owner directories

Use the full local Supabase stack with Storage. Apply local migrations with `DO_NOT_TRACK=1 pnpm supabase migration up`. Start the web app with `pnpm dev` and sign in as a Hospital Admin.

- Open `/clinic/owners` to register an owner, review potential matches and manage contact preferences. Open an owner to see all linked patients or start another registration.
- Open `/clinic/pets` to search, filter, sort and switch views. Select one or more existing owners, add a new owner in the same form or combine both. Choose the primary owner before saving.
- Open `/clinic/pets/:recordId` for patient details, owner links and registration history. Archive and restore from the profile. Use the archived filter to find hidden records.

Vets and receptionists can read both directories. Expired hospitals retain read access. No owner login is created. Appointment, clinical, vaccination and document tabs are placeholders. See [security](docs/05-SECURITY-RBAC.md) and [verification](docs/08-TESTING-STRATEGY.md).

## M10 appointment scheduling

Apply the local migrations with `pnpm supabase migration up`. As a Hospital Admin, open `/clinic/appointments` and expand **Calendar settings**. Set the hospital timezone, operating hours and each veterinarian’s working hours. Add breaks and leave as needed. Booking requires an active pet, a linked active owner and an available veterinarian.

Use **New appointment** or **Walk-in** to book. Open an appointment to change its status or use **Edit or reschedule** with the keyboard. Dragging a booking to another date or veterinarian opens the same form for confirmation.

## M12 vaccinations

Apply migrations locally with `pnpm supabase migration up` and start the web app. From **Vaccinations**, Hospital Admins can configure the catalogue and vets can approve the schedule settings. For a patient, create a scheduled dose or record an administration directly. Recording from a checked-in appointment preselects the assigned patient. An explicit schedule link completes that scheduled dose.

In the patient’s **Vaccinations** tab, an authorized veterinarian can issue a certificate, then use **Print or save as PDF** in the certificate window. The print view uses the hospital logo when available. The local database checks run with `pnpm db:test`. Live attachment workflows require the Supabase Storage service.
