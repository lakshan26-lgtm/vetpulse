# 08 · Testing strategy

## M17 local and continuous verification

See the [QA run ledger](12-QA-TEST-REPORT.md) and [release gates](16-RELEASE-READINESS.md). The isolated SQL harness runs the same assertions as the psql suite with simulated Auth and Storage. It cannot verify Supabase service behavior. Run `node scripts/qa-benchmark.mjs` for the synthetic dataset and restore rehearsal. Run `node scripts/check-public-assets.mjs` after building with Git on PATH or GIT_EXECUTABLE set to the Git binary. Windows and Linux checkouts preserve their native line endings during formatting.

This plan describes the target workflows. See TASKS.md for completed checks. Trace cases to [P1–P9](01-PRODUCT-REQUIREMENTS.md) and [B1–B7](07-BUSINESS-RULES.md).

## Test layers

- Use Vitest for pure domain decisions, validation, component behavior and API contracts. Control time and provider responses.
- Run integration tests against isolated Supabase instances built from migrations. Use actual user sessions and policies. Reserve privileged access for fixture setup and explicit privileged-path tests.
- Use Playwright for portal and hospital journeys, session changes, errors and keyboard navigation. Review screen reader behavior and contrast manually.
- Use synthetic clinics A and B, all five roles, linked and unrelated pets, a revoked link, distinct trial durations and active and expired access. Keep real contacts and production credentials out of fixtures.

## Acceptance matrix

| Coverage | Positive case | Failure or boundary case |
| --- | --- | --- |
| P1, B1 | Onboard A and assign its first administrator | Attempt assignment as staff of B. Retry a failed onboarding step and check for duplicate tenants. |
| P2, B2–B4 | Exercise both terms and manual review | Test immediately before, at and after the approved expiry boundary. Confirm authorized reads survive and writes fail across every backend path. |
| P3, P9, B5 | Retrieve approved fields for a verified pet through the API | Swap clinic and pet IDs, revoke the link and retry with the same session. Check lists, counts and files for leakage. |
| P4, B7 | Schedule and edit an appointment | Reference another clinic's pet. Exercise concurrent edits and timezone changes. |
| P5–P6, B6 | Record care and vaccination, then amend and inspect history | Attempt overwrite and stale amendment. Confirm prior content and audit attribution remain intact. |
| P7, B7 | Trigger an eligible reminder and inspect delivery outcome | Run overlapping workers, change eligibility and simulate a provider timeout. Check for duplicate dispatch. |
| P8, B4 | Exchange replies through an approved test channel | Reject spoofed senders and unrelated readers. Replay an inbound event and check for duplication. |

For each sensitive operation test direct requests, forged role claims and denied writes with no unintended side effects. Verify audit entries separately from operational logs. Repeat contract tests with a non-browser client. Use provider sandboxes for delivery acceptance once selected.

## Evidence per milestone

Record tested revision, environment, commands, passed, failed, skipped and unrun cases, and outstanding decisions in [TASKS.md](../TASKS.md). A blocked acceptance case stays open. Update documentation and change history before proposing the next milestone.

## M02 local SQL checks

Follow the [local database reset steps](../README.md#m02-local-database). Run `pnpm db:test` against the synthetic reset state. A failed assertion or unexpected SQL error aborts psql with a nonzero status. A successful run rolls back changes and leaves the fixtures intact.

The suite covers foreign keys independently of RLS, table privileges, anonymous requests, forged role claims, self-promotion, tenant data isolation, expired terms, active subscriptions, trial recovery evidence, object ownership, administrative onboarding and audit integrity. It uses real PostgreSQL roles and Supabase schemas. JWT verification, file transfer and HTTP clients need separate integration coverage when those workflows are approved.

## M03 authentication verification

Vitest checks role routing, selected membership and write permission decisions. Playwright uses an isolated development server with synthetic public settings and intercepted Auth and RPC responses. It checks registration links, recovery, denied access, logout, session expiry, tenant choice, owner restrictions and login accessibility. The SQL suite uses synthetic sessions inside its rollback transaction to check actual RLS, including revoked sessions, disabled profiles, bans and untrusted metadata. The browser fixtures do not replace a live email round trip. Follow the [M03 instructions](../README.md#m03-authentication) with local Mailpit for that check.

## M06 verification

Run the local seeded SQL suite to test payment intake across tenants and after expiry, immutable prices, evidence policies, forged and stale reviewers, missing files, rejection, duplicate decisions, calendar renewal, restored access and reviewer audit identity. Fixtures roll back. Vitest isolates the Edge handler and upload validation. Playwright exercises interrupted-access billing and the approval controls against intercepted APIs.

Before release use separate live accounts against a full test stack. Confirm Storage rejects oversized files, disallowed MIME types and replacement uploads. Verify actual download bytes, denial to a different clinic, and a declined submission followed by a fresh approved one. Race two review requests for one ID and check that exactly one succeeds, one term activates and the actor is recorded.

## M08 staff verification

SQL tests cover scoped roster reads, service-only mutation, forged role denial, expired access, registered accounts, recipient verification, replay, duplicate membership, audit transitions, independent deactivation and last-admin protection. Vitest exercises handler identity and email routing. Playwright intercepts API calls to test invitation acceptance, directory controls, role editing, mobile reflow, unauthorized navigation and expired read-only access. Before release test concurrent demotions, actual template delivery, resend throttling and a full deployed Edge round trip using separate test identities.

## M09 verification

Run `pnpm db:test` against local fixtures. Confirm atomic rollback, duplicate warnings, consent withdrawal, primary owner reassignment, multiple links, archival, dashboard counts, cross-clinic denial, photo metadata policies and role restrictions. Run `pnpm test`, `pnpm build`, `pnpm lint` and `pnpm test:e2e`. Browser responses are intercepted. Before release use live Storage to upload synthetic image bytes, verify the linked photo with another authorized reader, and confirm denial to another clinic, oversized uploads and attempts to replace an object.

## M10 scheduling verification

Run the seeded database suite with `pnpm db:test`. Run `bash supabase/tests/concurrent-booking.sh` against the local CLI stack for a two-session booking race. It uses an isolated database with synthetic fixtures. Unit tests cover hospital-local dates, daylight saving display and day totals. Playwright covers controls, confirmed drag-and-drop, role-specific workflows and mobile accessibility with intercepted API responses.

## M11 clinical verification

The local database suite covers transactional snapshots, duplicate consultations, immutable originals, stale versions, author attribution, tenant and role boundaries, expired writes and private attachment metadata. Browser tests cover SOAP draft input and unauthorized navigation with intercepted API responses. Live file transfers and full-stack clinical browser verification remain release checks.

## M12 verification

Database checks cover approved intervals, timezone status, eligible cohorts, audited overrides, completed schedules, certificate snapshots, RLS, expiry restrictions and private document metadata. Browser tests cover record submission, receptionist schedule access and printable certificates with intercepted API responses. Live Storage transfers and cleanup of unattached documents remain release checks.

## M13 notification verification

Run the seeded database suite with `pnpm db:test`. The separate `bash supabase/tests/concurrent-notifications.sh` check uses isolated local data and simultaneous PostgreSQL sessions to verify worker claims. Vitest verifies mock acceptance, delivery, failure, signed callbacks and template validation. Playwright validates hospital history and preferences entry, mock queue actions and the platform aggregate view with intercepted API responses. An end-to-end Cron-to-Edge invocation with configured secrets remains a deployment smoke test.

## M14 inbox verification

Run `pnpm db:test` against the local seeded stack for membership, private Storage policies, sender matching, retries, deduplication and opt-out checks. Run `pnpm test` for signature, freshness, file validation and mock delivery. Run `pnpm test:e2e` for intercepted Supabase requests and WebSocket changes, keyboard search, private notes, axe checks and mobile overflow.

Before rollout, run two authorized sessions and one unrelated clinic against a complete local stack. Post a signed synthetic event twice, verify one unread item per authorized user and no foreign update. Upload a synthetic attachment and invoke the M13 worker. Confirm the expected mock delivery event and denied foreign download. Keep payloads out of logs.
