# M18 · Production launch checklist

**NO-GO · 24 December 2026.** No production approval, hosting purchase, release publication or launch. Leave boxes open until the release manager attaches dated, redacted evidence for the exact candidate. Every mandatory item must pass. Stop immediately on data exposure, an unauthorized action or loss of recovery capability.

| Record | Current value |
| --- | --- |
| Candidate | Proposed v1.0.0, untagged working tree |
| Revision / deployment ID / database head | No approved SHA or deployment. Proposed head 20261223000500 |
| Release manager / DBA / incident lead | Unassigned |
| Staging verification / UAT / rollback approval | Pending / pending / pending |
| Decision file | release/launch-decision.txt contains NO-GO |

## Local evidence, 23–24 December 2026

| Gate | Result | Scope |
| --- | --- | --- |
| Candidate functionality | PARTIAL | M00–M04 and M06–M16 have local implementation evidence. The M05 onboarding gap, suspended subscriptions and incomplete platform screens remain. M17 and M18 stay open. |
| Build | PASS | Staging-mode fixture and local production-mode builds. No verified hosted settings. Vite still warns about bundle size and upstream annotations. |
| Static quality | PASS | TypeScript, ESLint, Prettier, Git whitespace checks and Deno checks for four functions. Both workflow YAML files parsed locally. GitHub jobs and environment policies have not been exercised. |
| Automated regression | PASS | 69 Vitest tests across 20 files and 176 Playwright cases across Chrome, Edge, Firefox and WebKit in 10.3 minutes. Synthetic fixture services only. Firefox auth suite was slow. |
| Hosting controls | PASS locally | One additional Node test simulated the static build and probes, including signup, stale revision and unexpected owner access failures. No remote smoke result. |
| Credential signatures | PASS for configured patterns | Checked 215 repository files and 32 built assets. No claim of complete vulnerability clearance. |
| Database and restore | PARTIAL | Embedded PostgreSQL verified synthetic RLS, bootstrap and restore. Cron/network, actual Auth, object bytes and concurrent live service checks remain outstanding. |
| Sign-off | BLOCKED | No staging deployment, hosted provider approval, live migration validation or stakeholder acceptance. 29 planned UAT cases, zero accepted. |

## Before authorizing deployment

- [ ] Product lead confirms all mandatory M00–M17 functions. Resolve first hospital creation and admin invite, subscription suspension, incomplete platform screens and reception registration expectations.
- [ ] QA signs the exact revision. Require clean GitHub validation including real database and concurrency jobs, all browser cases, accessibility review, dependency and credential scans. Resolve all critical/high findings and other release blockers.
- [ ] Security lead confirms two-hospital isolation via web, owner API, direct database, Storage, exports and live Realtime. Rehearse revocation, stale tokens, disabled accounts and trial expiry.
- [ ] DBA verifies separate projects, region and residency, backup retention, no production fixture users or records, private buckets, RLS, indexes, secret rotation and migration dry run. Restore database and file backups together in isolation and record elapsed time.
- [ ] Ops confirms approved hosting, protected previews and production, distinct project identities, domain ownership, DNS, HTTPS, headers, caching, restrictive redirects and current certificate. Confirm no unapproved purchase.
- [ ] Auth owner verifies invite, recovery, approved transactional SMTP, disabled signup, verified recipient, MFA enrollment, challenge enforcement and account recovery. Do not permit a privileged production session until the MFA flow has been demonstrated.
- [ ] Verify monitoring, responder access, incident rehearsal, alert delivery and redaction. Confirm live WhatsApp, SMS, email reminders and push remain off. No mock dispatch against real recipients.
- [ ] Deploy and verify a synthetic staging candidate after provider approval. Capture workflow, commit, URL, API contract, failed-access evidence, before/after migration inventory and load results.
- [ ] Complete [29 acceptance scenarios](17-UAT-TEST-PLAN.md). Obtain signed stakeholder and accessibility approvals. Verify prior compatible site, functions and restore point are available. Rehearse controlled rollback.
- [ ] Require the mandatory check on protected main. Test independent reviewer enforcement, denied self-approval, disabled bypass and environment-specific credentials.
- [ ] Change the decision through independent review only after blockers are closed. Rebuild, retest and obtain sign-off for the exact resulting SHA. Record separate written authorizations for production migrations, frontend deployment and launch. Authorization for one does not approve another.

## Approved window only

- [ ] Freeze changes, confirm rollback owner and identify the previous revision. Take the pre-change database and object backups. Abort for target mismatch or untested migration.
- [ ] DBA applies explicitly approved migrations. Capture health counts, audit checks and migration head. Deploy compatible Edge Functions, keep dispatch off and verify unauthorized requests fail.
- [ ] Activate the verified initial SUPER_ADMIN using the [runbook](19-OPERATIONS-RUNBOOK.md). Verify one platform grant and corresponding audit events.
- [ ] Independently approve controlled frontend delivery. Confirm expected revision, security headers, assets, deep links, owner denial, login, logout and session revocation. Use authorized read-only checks for production smoke. Never seed production.
- [ ] With hospital consent onboard the first real hospital, validate custom trial dates, first admin acceptance and grant isolation. Confirm approved staffing, timezone, subscriptions and support contacts.
- [ ] Check operational metrics at 5, 15 and 60 minutes. Escalate errors, revoke access or roll back as required. Close temporary bypasses and SHA approvals.
- [ ] Obtain final business launch decision separately. Publish notes and tag only with explicit publication approval. Record post-launch review within one business day.

## Decision record

Record UTC date, candidate SHA, signed evidence locations, reviewer identities, outstanding defects, residual risk owner, window, rollback deadline and final decision in the controlled change record. A checked file alone never constitutes approval.
