# M18 · Operations runbook

Status **prepared locally**. No live monitoring service, notification destination, hosted database or infrastructure account has been configured.

## First SUPER_ADMIN

### One-time sole-owner exception

For the first production grant only, the sole owner may explicitly approve their own named account in a private change record. This replaces the independent approver and ticket requirements in steps 1?6 for that grant. Keep the approval, operator identity and opaque reference together in the private record. Never publish account identifiers or credentials.

Verify the owner-supplied UID against the confirmed invited email in the authorized production project, successful MFA challenge, recovery and account eligibility. Require empty grant and bootstrap logs and zero existing sessions for the account. Use the existing restricted bootstrap function through an authorized database connection. For an automated transaction, abort on any mismatch, including a missing or duplicate audit entry. Verify the committed grant and audit records, then require fresh sign-in and MFA. This exception expires on the first grant and cannot be used for recovery, replacement or additional admins.

### Standard procedure

Use separate authenticated humans for identity approval and execution. This is a one-time database-owner operation. The migration creates an empty restricted audit table and an invoker function. It does not create any users. Never provision a default account, copy the local seed or insert role claims into user metadata.

1. Verify an empty platform grant list, no bootstrap record, correct project, migration head and approved ticket. Verify the named administrator out of band through the organization’s authorized contact. Record approval in an access-controlled ticket. Assign a dedicated email identity with no staff membership or owner role.
2. Invite through the Supabase Auth administrative interface. The invitation trigger creates an unprivileged profile. The recipient privately follows the link, sets their own unique password and signs in. Never collect or share passwords, OTPs, TOTP seeds, invite links or access tokens. The recipient may see access denied before the grant.
3. Enable TOTP enrollment and verification per environment. Require the recipient to enroll and verify their own factor through an approved Supabase Auth client. Confirm MFA challenge, session assurance and recovery before granting production access. Sign in and open /authenticator or choose Two-step verification on the access denied screen. Verify a fresh code after each new sign-in. Platform access requires AAL2 in both the token and the live session. Deploy review-payment before platform_mfa because the service-only payment RPC relies on the function to validate the caller token. Confirm password-only denial, MFA access and recovery with an authorized test account before the first production grant. No bypass by editing Auth tables.
4. Match the Auth UUID to the verified recipient independently. An authorized database operator uses an individually attributable session in the approved project. Bind the two psql variables interactively. Use an opaque approval reference of 3–80 letters, digits, hyphens or underscores. Do not place credentials on a command line.

```sql
\set ON_ERROR_STOP on
\prompt 'Verified account UUID ' account
\prompt 'Approval reference ' ticket
begin;
select vetpulse_private.bootstrap_super_admin(:'account'::uuid, :'ticket');
select count(*) as verified_bootstraps
from vetpulse_private.initial_admin_log l
join public.platform_admins a on a.id=l.grant_id and a.user_id=l.account_id
join public.audit_logs e on e.target_id=a.id and e.target_table='platform_admins'
where l.account_id=:'account'::uuid and l.approval_ref=:'ticket'
  and a.active and e.action='INSERT';
-- Review in this same session. Commit only for exactly one verified result.
```

5. Execute COMMIT only after checking the result, or ROLLBACK on doubt. Verify the stored DB operator and timestamp plus the independent ticket. Shared database usernames require separate human attribution via the change-management audit trail. The role audit trigger records the insert. The private log records session_user because an operator database session need not have an Auth subject.
6. Invalidate prior sessions, require fresh login, confirm platform access, verify an ordinary account remains denied and close the ticket. A second bootstrap is rejected even if the existing administrator is deactivated. Recovery or replacement must use a separate reviewed access change. Never truncate either audit table or rerun bootstrap to recover a password.

## Signals and response

Proposed thresholds require sign-off and staging calibration. Use built-in provider dashboards first. Assign a named primary and secondary before launch. Configure alerts only to approved restricted channels. No paid drain or alert subscription has been activated.

| Signal | Cadence and proposed trigger | First response |
| --- | --- | --- |
| Website, deep links, headers, revision, owner API denial | Verify action before and after delivery. Schedule an approved external probe every 5 min. Two failures or any unauthenticated data response | Confirm DNS and intended SHA, isolate a disclosure immediately, check last deployment |
| Browser errors and failed sign-ins | Inspect aggregate browser_error, unhandled_rejection and login_failed events. Five errors in 5 min or sudden increase | Reproduce on synthetic account. Check client version, Auth status and redirects |
| Auth provider | Review Auth dashboard hourly and on alert. More than 20 failures in 5 min or unusual recovery activity | Verify rate limits and SMTP. Escalate suspected account compromise |
| API and Edge | Structured edge_response by service and status. 5xx above 2% over 5 min with at least 50 calls, heavy 429s or p95 over 2 s | Compare releases, rate controls and database health. Use safe request IDs |
| Database | Run [read-only SQL](../supabase/ops/health.sql) after migrations and every 15 min through an approved operator. Alert immediately for any unprotected application table, missing/private-bucket failure, invalid index or sustained lock waits | Freeze affected writes and escalate to DBA. Check capacity and slow-query statistics without exporting query text |
| Notifications | Inspect overdue, abandoned and recently failed counts. Any expired lease or job over 15 min late in an enabled queue | Inspect scheduler and consent, pause dispatch, reconcile outcomes before retry. Disabled queues must remain idle |
| Backups | Daily plus pre-change. Backup older than approved RPO or failed object reconciliation | Halt rollout, notify incident lead and execute recovery drill |

Run the verify operation with EXPECTED_SITE_SHA equal to the currently approved deployment. The smoke script refuses redirects, compares the HTML marker, tests login fallback and checks the unauthenticated owner response. It does not perform a login or prove tenant isolation. Browser events currently remain local console events. Edge summaries go to runtime logs. No remote browser collector, automatic alert delivery or scheduled availability probe is live.

## Data handling and incidents

Allow only event name, service, UTC timestamp, elapsed milliseconds, status, aggregate counters, environment, release revision and generated correlation ID. Exclude exception text, raw URLs, queries, tokens, headers, session IDs, identities, object paths, addresses, medical details and bodies. Review provider default access logs separately. Restrict access, approve retention and verify purge. Never forward the browser console wholesale.

For a suspected exposure immediately isolate the affected path, stop dispatch, revoke compromised access, preserve restricted audit evidence and notify security and clinical leadership. Do not test against unrelated records. Rotate affected secrets in the correct environment, review outstanding sessions and use a second reviewer for reinstatement. For outages use [recovery procedures](20-DISASTER-RECOVERY.md). Record a UTC timeline, scope, decisions, reconciliation and preventive changes. The privacy lead determines required notices.
