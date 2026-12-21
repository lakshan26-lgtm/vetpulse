# 08 · Testing strategy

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
