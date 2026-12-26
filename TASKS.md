# VetPulse milestone tracker

The [roadmap](docs/10-DEVELOPMENT-ROADMAP.md) defines exit criteria. Checkmarks track completed work. M00 and M01 cover the roadmap M1 web foundation.

- [x] M0 — Document Phase 1 requirements, architecture, contracts, risks and decisions.
- [x] M00 (roadmap M1) — Application initialization and web foundation.
- [x] M01 — VetPulse UI design system, responsive shells and development showcase.
- [x] Supabase foundation — SDK, local CLI configuration, public environment settings, type generation and initialization tests.
- [x] M02 — Secure multi-tenant database foundation and SQL onboarding.
- [x] M03 — Supabase Auth, hospital selection and role-based access.
- [x] M04 — Super Admin reporting, hospital directory and details, protected navigation and future section placeholders.
- [ ] M05 — Hospital onboarding form and verified administrator assignment drafted. Pending migration testing, invitation delivery, access checks and staging acceptance.
- [x] M06 (roadmap M3) — Plan pricing, trial extensions, private evidence, manual review and transactional activation.
- [x] M07 — Hospital dashboard, scoped veterinarian counts, private branding, activity summaries, subscription warnings and permission-aware navigation.
- [x] M08 — Hospital staff directory, email invitations, verified acceptance, role changes, membership controls and audit history.
- [x] M09 — Hospital pet and owner directories, patient profiles, photo uploads, consent, linked ownership and archives.
- [ ] Remaining roadmap M4 — Owner mobile interface reserved for Phase 2. Verified API access is covered by M16.
- [x] M10 — Appointment scheduling, veterinarian availability, calendar views and status history.
- [x] M11 — SOAP consultations, prescriptions, attachments and immutable clinical history.
- [x] M12 — Vaccine catalogue, audited administrations, schedules, compliance and printable certificates.
- [x] M13 — Consent-aware vaccination reminders, mock providers, notification queues and monitoring.
- [x] M14 (roadmap M8) — Hospital inbox, signed incoming messages, mock dispatch and private attachments.
- [x] M15 — Hospital and platform reporting, aggregate SQL contracts, filters, charts, CSV and print-to-PDF.
- [x] M16 — [Mobile-ready API](docs/11-MOBILE-API-GUIDE.md), verified OWNER grants, safe projections, appointment requests, device lifecycle, shared client and OpenAPI contracts.
- [ ] M17 — [Comprehensive QA](docs/12-QA-TEST-REPORT.md). Local tests and fixes recorded. [NO-GO](docs/16-RELEASE-READINESS.md) pending full Supabase, concurrency, business workflow, accessibility and CI verification.
- [ ] M18 — [Phase 1 launch preparation](docs/18-PRODUCTION-LAUNCH-CHECKLIST.md). Hosting gates, admin bootstrap, monitoring, recovery guidance and UAT register prepared. Blocked by M17, environment provisioning, staging verification, full recovery, reviewer controls and stakeholder sign-off. No launch.
- [ ] M9 — Release verification and recovery rehearsal.

## M16 evidence and limits

Vitest covers the client, Edge handler and migrated PostgreSQL with simulated Auth and Storage. Playwright covers the existing web workflows. See the integration guide for deployment checks. Full Supabase container tests, live email, hosted migrations and Edge deployment remain outstanding. Mobile UI, offline synchronization and push delivery are outside M16.

## M0 evidence and limits

Review [product acceptance criteria](docs/01-PRODUCT-REQUIREMENTS.md), [open questions](docs/07-BUSINESS-RULES.md) and the [architecture decisions](docs/decisions/0001-shared-backend.md). Verify file presence and relative links. No application, migrations or deployed services exist in this milestone. Runtime tests are inapplicable.

## M00 evidence and limits

Workspace based on c1ce418. Installed dependencies, started the Vite server and inspected the welcome page in Chromium. Strict type checking, build, lint, three Vitest cases and two Playwright cases passed. See [README](README.md) for reproduction. The browser CDN denied access locally, so tests used system Chromium. GitHub-hosted CI and a full accessibility audit remain unverified.

## M01 evidence and limits

Workspace based on c1ce418. Run the [design system checks](docs/06-DESIGN-SYSTEM.md) with the [workspace commands](README.md). The production build, strict TypeScript, lint, 3 Vitest cases and 8 Chromium Playwright cases passed. Axe reported no violations in the tested states across both themes. The production route exclusion and 320px-wide navigation passed. Manual screen reader testing and other browser engines remain unverified. The logo is an SVG trace of the supplied artwork.

No further milestone is approved. Layout previews have no authentication, business logic or Supabase integration.

## Supabase foundation evidence and limits

The workspace includes CLI 3.7.0, the JavaScript SDK, local project configuration, a lazy typed client, separate environment templates and a local type-generation command. No project migrations, business tables, authentication screens or remote links were added.

Frozen installation, staging and production builds, strict TypeScript, ESLint, Prettier, 17 Vitest tests and 8 Playwright tests passed. The builds ran without hosted credentials. Vite configuration checks used synthetic values. No live staging or production connection was tested.

- [x] M02 resolved database-only startup and type generation. Full-stack service health remains separate.

## M02 evidence and limits

Local Supabase PostgreSQL 17, based on workspace revision c1ce418. See [the local reset procedure](README.md#m02-local-database). Only the public database foundation and private evidence metadata policies are implemented. The database-only path used an equivalent single-layer image assembled from the official PostgreSQL filesystem and configuration because of the cloud Docker VFS storage overhead.

Auth and Storage container health probes reported proxy errors during full-stack startup. Direct health requests succeeded, but end-to-end Auth and upload tests remain outside this database check. Payment review authority, staff management and activation remain restricted pending approval. No hosted migration or clinical work was performed.

The local reset applied all three migrations and seeded both hospitals. All 50 SQL checks passed twice and regenerated types matched the clean database. Production build, strict type check, ESLint, formatting, 17 Vitest tests and 8 Chromium tests passed. No hosted deployment.

## M03 evidence and limits

Both new migrations applied locally and the database types were regenerated. Production build, lint, formatting, strict type checking, 26 Vitest tests, 14 Playwright tests and 66 SQL checks passed. The browser suite intercepts Supabase requests. A separate local Chromium run followed Mailpit invitation and recovery links, set passwords, signed in, fetched a VET membership from PostgREST, reached the trial dashboard and signed out. Temporary staff profiles and memberships were disabled after verification.

Local container health probes and custom template loading encountered proxy errors. The stack was started with the CLI health-check override after direct local checks. The live email run used Supabase's default redirect flow. Token-hash handling was also exercised with local verification tokens. Hosted SMTP, deployed redirects and production settings were not tested. No business module or hosted deployment was included.
