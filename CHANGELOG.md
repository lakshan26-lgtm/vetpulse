# VetPulse changelog

## Unreleased

- Drafted database enforcement of two-step verification for platform grants and a matching payment review check. Deploy the updated payment function and authenticator UI together with the platform MFA migration after verification. No live grant is issued by these changes.

- Added a local authenticator enrollment and challenge screen at `/authenticator`. Verification alone grants no platform role.
- Added **Hospitals → Add hospital** with administrator eligibility checks, trial length and duplicate request protection. Requires migration `20261224000100_verified_onboarding.sql`. These changes are untested and have not been released.

- In the isolated demo, open Staff Management as the sample hospital admin. Add, edit, deactivate and reactivate fictional users. Changes survive a refresh in the same tab. No emails, real accounts or production writes occur. Run `node scripts/demo-smoke.mjs` with `pnpm demo` running to verify the workflow.

- The Vercel preview for `fix/vetpulse-release-verification` and `pnpm demo` use the same in-browser sample account and synthetic records. Open `/forgot-password`, return to sign-in and submit the prefilled form. No recovery email is sent. Production and other preview branches continue to require their own Supabase configuration.

### Fixed

- Restored the private payment evidence bucket fixture in the disposable concurrency database. Schema-only copies omit bucket rows. Verify with `bash supabase/tests/concurrent-booking.sh` on the local Supabase stack.

- The inbox refreshes the current staff member's unread count when a Realtime event arrives during the first read. Run `pnpm exec vitest run apps/web/src/inbox/refresh.test.ts` to check the race and hospital and user isolation.
- The receptionist access test waits for sign-in before opening the clinical workspace by URL. It checks both the forbidden redirect and the absence of medical record requests. These Playwright checks use synthetic data and do not verify live Supabase access controls.

### Added

- Run `pnpm demo` and open http://127.0.0.1:5188/login for a read-only walkthrough of the dashboard, four pets and three owners. The banner contains synthetic credentials. This local server uses in-memory fixtures and has no production connection. Run `node scripts/demo-smoke.mjs` with Chrome while the server is running to verify access, records and denied writes.

- M18 preparation only. Added protected frontend delivery and verification scripts, operator-only initial administrator provisioning, limited operational events, synthetic restore checks, role guides, UAT cases and [unpublished v1.0.0 notes](docs/23-RELEASE-NOTES-v1.0.0.md). Production remains blocked.

- M17 in progress. Added cross-browser and owner HTTP tests, isolated SQL regression and recovery checks, synthetic performance measurements, credential checks and a combined CI gate. See [release blockers](docs/16-RELEASE-READINESS.md).
- Added payment submission retry keys and default-deny row security for private staff invites and trial history. Optimized directory and calendar membership checks and deferred billing UI loading.

- M16 adds the verified owner API, clinic-specific link approval, revision-bound clinical summaries, appointment requests with staff approval, owner messaging, device registration and push preferences. Includes typed shared client, OpenAPI 3.1 specification, integration guide and isolated PostgreSQL tests. Requires the owner API migration and api Edge Function before use.

- M15 adds hospital and platform analytics with role-scoped aggregates, vaccination compliance, currency-separated revenue, filterable charts, CSV and print-to-PDF.

- M14 adds the shared hospital inbox, assignment and activity history, internal notes, personal unread counts, Realtime refresh, private files, signed inbound processing and consent-aware mock replies.

- M13 adds configurable vaccination notification rules and templates, channel consent history, a durable retry queue, mock channel adapters, authenticated Cron dispatch, signed delivery handling, and notification views for Hospital Admin and Super Admin.

- M12 adds the vaccine catalogue with veterinarian approval, scheduled doses, finalized administration records, immutable amendments, vaccination compliance and printable certificates. Integrated patient, appointment, clinical and dashboard views.

- M11 adds the veterinarian clinical workspace, SOAP drafts, finalized records, versioned amendments, prescriptions, vitals, private clinical attachments and patient and appointment integration.

- M10 adds appointment scheduling, day, week, month and list views, veterinarian availability, booking conflict protection, status history and appointment summaries on the dashboard and patient profile.

- M09 adds hospital pet and owner management, transactional registration with multiple ownership links, duplicate review, consent, archival and private photos. Patient profiles include activity history. Dashboard totals, recent registrations and species counts now use active directory records. Vets and receptionists have read-only access.

- M08 adds the hospital staff directory, role matrix, photo and contact details, email invitations for new and existing accounts, explicit acceptance, resend and cancellation. Added a staff Edge Function, protected directory reads, serialized updates, last-admin safeguards and role transition auditing.

- M07 adds the hospital dashboard with private hospital logos, a personalized welcome, active veterinarian counts, limited administrator activity, access warnings and role-aware navigation. Future modules show unavailable states and disabled actions. Added SQL, validation and accessible browser tests.

- M06 adds Super Admin plan and trial management, hospital billing and private evidence uploads, payment search, manual Edge Function review, price snapshots and serialized activation and renewal. Includes migrations, database types and security, browser and handler tests.

- M04 Super Admin dashboard and searchable hospital directory with audited detail views. Added protected reporting RPCs, optional payment amounts and currencies, generated database types, SQL security checks and browser coverage.

- M03 Supabase login, email recovery, invitation acceptance, hospital selection, session and access screens, protected role destinations, membership-based navigation and entitlement warnings. Added session-aware RLS, a trusted access RPC, invitation profile provisioning, generated types and access tests.

- M02 local database foundation with nine RLS-protected tables, atomic hospital onboarding, tenant-bound billing, private payment evidence, audit triggers, local fixtures, SQL security tests and generated TypeScript types.

- Supabase foundation with a pinned CLI, local configuration, typed lazy client, public configuration validation, environment templates, database type generation and client tests.

- M01 design system with the supplied VetPulse wordmark traced as SVG, light and dark tokens, Inter and Nunito Sans, shared controls, feedback, responsive layout previews, development-only showcase and axe browser checks.

- M00 application initialization with a pnpm workspace, React welcome page, shared UI and validation, strict TypeScript, linting, formatting, Vitest, Playwright and GitHub Actions. The optional greeting is held in memory only.

- Repository guidance in [AGENTS.md](AGENTS.md) covering project scope, stack, security and milestone approval.
- Phase 1 [product requirements](docs/01-PRODUCT-REQUIREMENTS.md), [architecture](docs/02-SYSTEM-ARCHITECTURE.md), [database design](docs/03-DATABASE-DESIGN.md) and [API specification](docs/04-API-SPECIFICATION.md).
- [Security and roles](docs/05-SECURITY-RBAC.md), [design system](docs/06-DESIGN-SYSTEM.md) and [business rules with unresolved decisions](docs/07-BUSINESS-RULES.md).
- [Testing strategy](docs/08-TESTING-STRATEGY.md), [deployment plan](docs/09-DEPLOYMENT.md), [roadmap](docs/10-DEVELOPMENT-ROADMAP.md) and [milestone tracker](TASKS.md).
- Architecture records for the [required shared backend](docs/decisions/0001-shared-backend.md) and [proposed versioned API](docs/decisions/0002-versioned-api.md).

The earlier M0 baseline contains documentation only. No application features or database resources were released.
