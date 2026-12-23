# 05 · Security and role-based access control

See the [M17 security review](13-SECURITY-AUDIT.md) for the executed role matrix, private-table RLS requirements and remaining live service checks.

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
| Active SUPER_ADMIN | Directory, plan catalog, clinic rename and atomic onboarding with an existing profile as first administrator. May manage plans, extend trials, read billing records and review evidence. No automatic access to staff settings or clinical data. |

The backend derives identity from auth.uid(). Helpers in vetpulse_private have a fixed empty search path and check current rows. RPC callers cannot supply a role or an existing clinic ID for onboarding. Only onboarding creates membership through the API. Administrative grants, trial edits, subscription activation, review and audit access have no client write path. Table grants are explicitly revoked from service_role too. Database owners remain trusted and can bypass RLS.

The private payment-evidence bucket accepts one new object named `<clinic UUID>/<payment UUID>` per pending submission. Storage must set owner_id to the caller. Only the submitting active clinic administrator may upload. That submitter and active Super Admin reviewers can read the object. Both the subscription and payment must be pending at upload. There are no client replacement or deletion policies. Use Storage APIs for real uploads. Tests exercise object metadata policies inside a transaction and roll back.

Each mutation on the eight non-audit tables generates an audit row within the transaction. The actor is null for system operations without an authenticated subject. No client can insert, update or delete logs. This is application-level protection and does not provide tamper resistance against a database owner.

## M03 authentication and navigation

| Trusted grant | Initial route |
| --- | --- |
| SUPER_ADMIN | /platform/dashboard |
| CLINIC_ADMIN, VET | /clinic/dashboard |
| RECEPTIONIST | /clinic/appointments |
| OWNER only | /403 with Phase 2 notice |

Platform grants take precedence at login. Multiple staff memberships without a valid remembered choice require /select-hospital. Dashboard and billing navigation follow active hospital membership. Unavailable sidebar sections are disabled. No clinical or appointment data permissions are implied.

The session migration adds restrictive policies to all nine application tables. The JWT subject and session ID must match a live Auth session. An expired session, disabled profile, deleted account or current Auth ban cannot use prior grants. The same checks run in the security-definer membership and platform helpers used by Storage and onboarding. An invitation provisions a profile only. The owner flag is reserved for future use and confers no pet access. Ordinary clients cannot edit these account flags.

The access RPC uses database time for trial and paid periods. Read-only status retains the M02 payment evidence exception. The UI shows the explicit expiry instant, without assuming a grace period or early-warning threshold. Access state can lag by a polling interval in the UI. Backend checks remain authoritative.

## M04 platform boundary

Every /platform route requires SUPER_ADMIN. Each reporting RPC independently checks the current session, enabled profile and active platform grant via vetpulse_private.is_super(). The security-definer functions use an empty search path and qualified objects. Authenticated callers have execute permission only on the reporting interface, with no direct access to the private summary view. Reports omit clinical records, contact details, payment evidence and raw audit payloads. Dashboard and directory refreshes do not create VIEW events. Hospital detail reads do.

## M06 review boundary

The function authenticates the bearer token with Auth before passing the validated user ID and signed session ID to the service-only transaction. The database checks the live session, account and platform grant and prevents self-review. Row locks on payment, clinic and subscription serialize competing approvals. Both payment and term must be pending. Approval requires matching immutable evidence metadata and the frozen price. Existing audit triggers capture the reviewer on both mutations. The terminal payment retains the decision, time and rejection reason. A new submission creates a separate record.

Bucket MIME and size constraints do not inspect file contents. Treat evidence as untrusted. Check for reuse across distinct payment IDs manually.

## M07 hospital dashboard

Active CLINIC_ADMIN and VET memberships grant dashboard reads for that hospital, including during read-only access. RECEPTIONIST retains the appointments destination. OWNER and platform-only accounts have no hospital dashboard access. The database independently checks session validity, account status and membership for each summary request and logo read.

Only administrators see subscription management links and recent hospital activity. The activity feed contains up to five changes to the hospital, settings, payments or subscription records. No identities, record IDs, evidence, amounts, clinical content or audit payloads are returned. The dashboard exposes neither raw logs nor the staff roster. Future module entries confer no route or write privileges.

## M08 staff authority

| Hospital role | Workspace | Staff access |
| --- | --- | --- |
| CLINIC_ADMIN | Dashboard and subscription | Read directory and photos. Manage staff with active trial or subscription. |
| VET | Dashboard | None |
| RECEPTIONIST | Appointments | None |

Platform authority alone grants no hospital roster access. The Edge Function validates the caller with Auth. PostgreSQL verifies the live session and enabled identity, serializes writes per clinic, checks entitlement and derives the administrator role from that clinic. Direct client mutation is denied. Only the three hospital roles are accepted. Demotion or deactivation requires another active administrator with an enabled, non-banned account.

New recipients receive an Auth invitation. Existing confirmed users receive an email through the Auth OTP endpoint with account creation disabled. Joining requires a live session, confirmed matching email, matching known account ID where present, an outstanding invitation and writable hospital. Only the stored role is applied. Shared sign-in addresses and passwords cannot be edited by a hospital administrator. Account bans and global profile changes remain outside staff management.

## M09 approved directory permissions

| Active hospital role | Directory and profile reads | Registration, edits, photos and archival |
| --- | --- | --- |
| CLINIC_ADMIN | Yes | Active trial or subscription required |
| VET | Yes | No |
| RECEPTIONIST | Yes | No |
| Platform-only or OWNER-only | No | No |

The read grant includes contacts, allergy information, notes, related owners and pets, and linked photos in that hospital. Direct writes are revoked. The database checks membership and entitlement on every save and archive operation. Storage policies constrain uploads to the administrator’s clinic path and uploader identity. Attaching a new photo requires the uploader and tenant to match. Downloads require a record readable by RLS. No client overwrite or delete policy is granted. The private patient-documents bucket has no client access. Directory links never verify owner identity or grant Phase 2 access.

## M10 scheduling authority

Active Hospital Admins configure schedules and appointment types. Hospital Admins and receptionists can read and manage hospital appointments. Veterinarians can read their own appointments and availability plus hospital hours, and update assigned appointment statuses. All writes require active entitlement. Platform-only and owner-only accounts have no appointment access. Direct table writes are denied.

## M11 clinical authority

The existing matrix leaves Hospital Admin clinical access undecided. The clinical workspace, tables and attachment reads are limited to active veterinarians in the record's clinic. The original author may draft, finalize or amend during an active trial or subscription. For appointment-linked writes, the author must also be the assigned veterinarian. An expired clinic retains authorized reads. Receptionist, platform and owner roles have no clinical access through those roles alone. Immutable versions are inserted only through the validated transaction. Clients have no update or delete permission on clinical tables or attached Storage objects.

## M12 vaccination authority

Hospital Admins manage vaccine catalogue metadata. Veterinarians approve active catalogue entries, manage schedules, finalize doses, and issue certificates. The original recording vet can append audited corrections. Receptionists can read schedules and open appointment booking. Clinical administration fields, certificates and attachments are veterinarian-only. All changes require write entitlement and active membership. Direct table and clinical object mutations are denied outside the authorized workflows.

## M13 notification authority

Hospital Admins can read history, configure templates and rules, record channel consent, and queue synthetic tests or retry eligible failures. Writes require live entitlement. Staff, owner and platform roles do not inherit access to hospital notification rows. Super Admin monitoring exposes aggregates only. Service credentials and render payloads remain in the worker. The public Edge gateway uses operation-specific worker bearer or webhook signature verification.

## M14 inbox authority

The approved matrix gives active CLINIC_ADMIN, RECEPTIONIST and VET members the full hospital inbox, including internal notes. Assignment identifies responsibility and does not narrow this shared access. Each staff member sees only their own read receipts. Platform-only and owner-only identities have no access. Expired hospitals retain reads. Mutations, including receipts, private uploads, inbound ingestion and new dispatch claims, require entitlement.

The browser uses RLS reads and authenticated actions. Only conversations are published to Realtime for inbox refresh. No message body enters the change feed for this feature. Uploads require a tenant path and uploader identity. Downloads require an attached object in an authorized thread. The worker checks file signatures before sending. Only OUTBOUND rows enter provider processing. Notes and activity never enter this path.

The signed mock adapter is trusted to assert a verified owner UUID and destination clinic. The database additionally requires a matching current contact. Contact alone never identifies anyone. Unverified senders remain isolated for staff review and cannot receive replies. Live adapters must bind a verified provider account to its hospital and establish sender identity independently before asserting an owner. Never log payloads, signatures or destinations.

## M16 verified OWNER

Separate the platform activation decision from clinic proof review. A live confirmed invited identity requires SUPER_ADMIN activation and a CLINIC_ADMIN grant on each directory link. The API derives scope from current links on every call. Never trust client role, actor or tenant parameters. Auth verifies the token before the service-only RPC receives the validated subject and session. The database checks the session, account status, confirmation, role and grant. Direct anonymous and authenticated execution of owner_api_v1 is revoked. Limit validated owner requests to 60 per account per database minute. Apply upstream abuse controls for invalid credentials and malformed traffic.

Release only explicit projections. No notes, drafts, internal activities, audit data, attachments, bucket names, object keys, provider secrets or push tokens are returned. Existing staff Storage policies stay intact. No owner file is approved for signing. Any future download must require fresh resource authorization and a short expiry. Audit triggers capture verification, release, account/device changes and scheduling decisions. An additional audit event identifies the sender of inbound owner messages. Trial expiry blocks tenant mutations while preserving reads, grant revocation and personal account controls. See [owner integration](11-MOBILE-API-GUIDE.md).
