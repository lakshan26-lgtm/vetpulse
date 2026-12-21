# 05 · Security and role-based access control

## Authority boundaries

| Role | Confirmed scope | Pending decisions |
| --- | --- | --- |
| SUPER_ADMIN | Manage tenants and assign the first hospital administrator | Payment review, support access and subsequent administrator changes |
| CLINIC_ADMIN | Hospital administrator within the assigned tenant | Staff management, billing and clinical permissions |
| VET | Hospital role | Clinical authorship, amendments, scheduling and communications |
| RECEPTIONIST | Hospital role | Directory, appointment, messaging and clinical visibility |
| OWNER | Access limited to verified linked pets | Visible fields, allowed actions, messaging and verification procedure |

No role name implies unrestricted access. Deny unspecified operations until the permission matrix is approved. Platform management alone grants no clinical access.

## Enforcement checklist

1. Validate the Supabase Auth session. Resolve grants and current membership or owner identity from trusted records. Reject attempts to self-assign roles or verify one's own access through profile updates.
2. Match the requested clinic, target record and related records. Enforce RLS for reads and writes, including checks on new row values. Restrict database grants, views and callable functions so they cannot bypass policies.
3. Require an authorized operation and field set. For OWNER requests, verify current pet linkage for every pet in scope. Require thread participation for conversations. Block indirect disclosure through search, counts, attachments and cached responses.
4. Evaluate subscription restrictions on the backend at write time. Cover direct SQL API access, RPCs, Edge Functions, Storage and scheduled jobs. A stale session or delayed Cron run cannot extend a trial.
5. Keep Storage private. Authorize path and object ownership on upload, download, replacement and deletion. A client-supplied path is insufficient evidence of ownership.
6. Never commit secrets or expose service-role keys in clients, logs or artifacts. Prefer user-scoped requests. Privileged services can bypass RLS and must independently enforce the same checks with narrowly scoped operations.
7. Preserve clinical originals and amendment history. Protect audit events against ordinary edits and deletion. Record actor, action, affected record, timestamp and applicable clinic for sensitive changes such as grants, link verification and payment review. Avoid recording message bodies, clinical text or credentials in operational logs.

## Verification

Run [negative tests](08-TESTING-STRATEGY.md) against actual policies and privileged entry points. Include revoked links, forged clinic IDs, mixed-clinic joins, role changes during a session and retries after expiry. Retention, incident notification and regulatory obligations require explicit review.

## M02 enforced access

The following is the initial database boundary. Explicit approvals are still needed for broader staff administration, audit readers, reviewers and subscription activation.

| Identity | Allowed in the public schema |
| --- | --- |
| Anonymous | No table access or onboarding |
| Authenticated profile | Own profile and own platform grant. No patient access. |
| Active staff | Own active membership, clinic metadata and display settings. No roster or billing access by default. |
| Active CLINIC_ADMIN | Also reads plans and own clinic subscriptions and payments. May update the display setting during a trial or effective active term. May submit pending payment evidence even after expiry. |
| Active SUPER_ADMIN | Directory, plan catalog, clinic rename and atomic onboarding with an existing profile as first administrator. No automatic access to staff settings, evidence or clinical data. |

The backend derives identity from auth.uid(). Helpers in vetpulse_private have a fixed empty search path and check current rows. RPC callers cannot supply a role or an existing clinic ID for onboarding. Only onboarding creates membership through the API. Administrative grants, trial edits, subscription activation, review and audit access have no client write path. Table grants are explicitly revoked from service_role too. Database owners remain trusted and can bypass RLS.

The private payment-evidence bucket accepts one new object named `<clinic UUID>/<payment UUID>` per pending submission. Storage must set owner_id to the caller. Only the submitting active clinic administrator can upload or read that object. Both the subscription and payment must be pending at upload. There are no client replacement or deletion policies. Use Storage APIs for real uploads. Tests exercise object metadata policies inside a transaction and roll back.

Each mutation on the eight non-audit tables generates an audit row within the transaction. The actor is null for system operations without an authenticated subject. No client can insert, update or delete logs. This is application-level protection and does not provide tamper resistance against a database owner.

## M03 authentication and navigation

| Trusted grant | Initial route |
| --- | --- |
| SUPER_ADMIN | /platform/dashboard |
| CLINIC_ADMIN, VET | /clinic/dashboard |
| RECEPTIONIST | /clinic/appointments |
| OWNER only | /403 with Phase 2 notice |

Platform grants take precedence at login. Multiple staff memberships without a valid remembered choice require /select-hospital. Staff navigation is limited to the requested placeholder destinations. No clinical or appointment data permissions are implied.

The session migration adds restrictive policies to all nine application tables. The JWT subject and session ID must match a live Auth session. An expired session, disabled profile, deleted account or current Auth ban cannot use prior grants. The same checks run in the security-definer membership and platform helpers used by Storage and onboarding. An invitation provisions a profile only. The owner flag is reserved for future use and confers no pet access. Ordinary clients cannot edit these account flags.

The access RPC uses database time for trial and paid periods. Read-only status retains the M02 payment evidence exception. The UI shows the explicit expiry instant, without assuming a grace period or early-warning threshold. Access state can lag by a polling interval in the UI. Backend checks remain authoritative.
