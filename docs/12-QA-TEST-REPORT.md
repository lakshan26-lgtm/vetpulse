# M17 quality assurance report

23 December 2026 · **INCOMPLETE · NO-GO** · Windows x64 working tree including M16 and M17. No production changes. Evidence covers the repository's M00–M16 workflows and the acceptance matrix in [testing strategy](08-TESTING-STRATEGY.md). No claim of exhaustive path coverage.

## Run ledger

| Check | Expected | Observed |
| --- | --- | --- |
| Production build and strict TypeScript | Successful output | PASS. Vite warns about the main chunk and upstream Zod annotations. |
| ESLint, Prettier and Git whitespace checks | No errors | PASS after importing Node globals explicitly and formatting changes. Prettier now detects checkout line endings. |
| Vitest | No failed tests | PASS. 66 tests in 17 files. Includes one test running 284 SQL PASS notices, not 284 separate Vitest tests. |
| Four-browser Playwright run | All cases pass | 169/172 passed in 9.2 minutes with four workers. Firefox timed out on logout, platform navigation and staff denial. |
| Focused rerun | Retry failures, check changed billing and new owner HTTP case | PASS 20/20 in 1.7 minutes with two workers. Five cases per browser, including all three earlier failures. This is not a fresh full run of the final tree. |
| Local dependency and credential checks | No high advisories or matched secret signatures | PASS for tested patterns and registry snapshot. See [security](13-SECURITY-AUDIT.md). |
| PostgreSQL migration and policy harness | Fresh schema, two independent hospitals and denied access | PASS on PGlite except excluded cron/network migration. Real local Supabase stack BLOCKED by missing Docker. |
| Recovery and load | Restore synthetic data and time repeatable reads | PASS for fixture counts. See [measurements](14-PERFORMANCE-REPORT.md). |
| Accessibility | Keyboard, axe, reflow and assistive technology | PARTIAL. See [accessibility](15-ACCESSIBILITY-AUDIT.md). |

## Workflows and boundaries

| Milestone and expected outcome | Result and gap |
| --- | --- |
| M00–01 greeting, modal focus, tokens and production routing | PASS in browser fixtures. Development showcase excluded in production. |
| M02–04 authenticated routing, role restrictions, custom trials and new clinic with first administrator | SQL onboarding, first membership, audit and denied requests PASS. Browser login and role navigation PASS with mocked Auth after rerun. M05 hospital creation and initial admin invitation through UI BLOCKED. Users, audit and settings still have placeholder content in the platform portal. |
| M06 expired accounts can read and submit evidence, manual review controls activation | Monthly approval, yearly renewal, rejection reason, stale/duplicate review denial, cross-tenant access and keyed intake retry PASS in SQL. Mocked UI submission and approval PASS. Concurrent approval BLOCKED. Independent subscription suspension workflow NOT IMPLEMENTED. |
| M07–08 dashboard and staff lifecycle | Mocked invite, acceptance, role changes and read-only directory PASS. SQL last-admin protection and inactive access checks PASS. Actual email delivery NOT RUN. |
| M09 owner and pet registration, photos and verified contacts | Registration, links, consent, archive and Storage metadata checks PASS. Real object transfer BLOCKED. |
| M10 available calendar slots, assigned vets and conflicting appointments | Calendar, booking, drag confirmation and check-in PASS on fixtures. SQL overlap and schedule checks PASS. Simultaneous connections BLOCKED. |
| M11 SOAP, finalization and immutable amendments | Draft PASS in browser. Finalization, amendment history and stale writes PASS in SQL. Browser finalization through amendment NOT RUN. |
| M12 vaccine record, correction, due dates and certificate | SQL and mocked browser workflows PASS. Binary PDF checks only in Chrome and Edge. |
| M13 scheduled reminders and consent | Queue generation, retries, deduplication and mock delivery PASS. Cron, competing workers and provider integration BLOCKED. |
| M14 conversations and private messages | SQL inbound and reply, internal notes, unauthorized sender and private file tests PASS. Browser unread count refresh uses a simulated socket. Live cross-hospital subscriptions BLOCKED. |
| M15 scoped analytics, CSV, charts and print | SQL scoped reporting, CSV sanitization, accessible chart data and browser export PASS with synthetic data. Live export reconciliation NOT RUN. |
| M16 confirmed OWNER access | PGlite covers two hospitals, multiple pets, unverified and revoked links, message denial, device lifecycle and booking review. Playwright runs the real HTTP handler on loopback with simulated Auth and RPC. Real gateway and refresh lifecycle BLOCKED. |

## Reproduce

Use pnpm 11.25.0 with a frozen install. Run pnpm build, pnpm lint, pnpm format:check, pnpm test and pnpm audit --audit-level high. Run the asset check after building. Set QA_BROWSERS=1 and run pnpm exec playwright test --workers=2 with installed Chrome, Edge and Playwright Firefox/WebKit. The web suite uses local preview and fixture ports 4173 and 5199. No test should target hosted patient data.

The SQL adapter supports the suite's literal set and single-row gset directives. It starts a fresh SQL batch on role changes so approval and entitlement use distinct statement clocks. Auth and Storage are minimal test relations. The original psql suite remains mandatory in CI. See [release decision](16-RELEASE-READINESS.md).
