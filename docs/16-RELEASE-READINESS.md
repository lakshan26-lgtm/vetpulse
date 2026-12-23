# M17 release readiness

**NO-GO · M17 remains open.** No production deployment, hosted schema change, live messaging or data migration occurred.

## Mandatory gates

| Gate | State | Evidence needed to close |
| --- | --- | --- |
| Build, type checking and local regression | PASS with warnings | Preserve the [run ledger](12-QA-TEST-REPORT.md). Re-run final tree in clean CI. |
| Security and tenant isolation | PARTIAL | No isolation failure observed locally. Exercise direct PostgREST, Storage access, Realtime subscriptions, expired and revoked sessions and owner API through a real disposable two-hospital stack. Any cross-hospital disclosure stops release. |
| Migrations and concurrency | BLOCKED | Docker is unavailable here. Apply every migration including cron/network, verify fresh install and upgrade, run original psql suite, two-session booking and payment review and concurrent notification claims. |
| Full business workflows | BLOCKED | Complete hospital onboarding and first-admin invitation UI, resolve subscription suspension behavior, and validate real Auth invitations, recovery, approval, clinical finalization and corrections. Confirm the intended scope of placeholder platform sections. |
| Operations and recovery | BLOCKED | Rehearse full database plus object restoration and worker recovery. Verify SMTP, delivery sandbox, secrets, alerting and log redaction. Agree recovery and retention objectives. |
| Accessibility and performance | PARTIAL | Finish [manual accessibility checks](15-ACCESSIBILITY-AUDIT.md) and evaluate [representative workloads](14-PERFORMANCE-REPORT.md) on staging. |
| Merge control | BLOCKED | Validate workflow on GitHub and require the mandatory status for protective branch rules. Local workflow changes alone do not enforce remote merging. |

## Clean verification order

1. Install the frozen pnpm lockfile on Node 24. Run lint, format:check, build and test. Run the high-severity dependency audit, asset scan and OpenAPI generation drift check.
2. In a disposable local Supabase environment only, run pnpm supabase start, pnpm db:reset and pnpm db:test. The reset is destructive to the local database. Run both scripts under supabase/tests/concurrent-*.sh with Bash. The booking script also exercises payment review. Review logs without publishing privileged output.
3. Run the four-browser suite on fixture servers with QA_BROWSERS=1. Repeat critical workflows with real synthetic sessions against a separate disposable stack. Verify attachment bytes, disabled accounts, direct role enforcement, concurrent reviews and retries. Record negative as well as positive evidence.
4. Review [security findings](13-SECURITY-AUDIT.md), capture restore evidence, resolve open blockers and obtain sign-off. Keep the production rollout separate from M17.
