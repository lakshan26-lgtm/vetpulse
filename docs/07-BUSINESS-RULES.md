# 07 · Business rules and decision register

## Confirmed requirements

| ID | Rule |
| --- | --- |
| B1 | Each hospital is a tenant. SUPER_ADMIN manages tenants and assigns the first CLINIC_ADMIN. |
| B2 | Configure trial duration per hospital. An expired trial without an active subscription makes the hospital read-only. Existing read permissions still apply. |
| B3 | Support monthly and yearly subscriptions and manual payment verification. |
| B4 | Enforce tenant isolation, role checks and subscription restrictions on the shared backend. |
| B5 | OWNER access is restricted to verified linked pets. A link is necessary but does not grant every action. |
| B6 | Maintain audit logs and preserve original clinical records with full amendment history. |
| B7 | Support owner and pet management, appointments, medical records, vaccinations, automated reminders and two-way messaging in Phase 1. |

An active trial or subscription does not confer role permissions. A submitted payment is not proof of manual verification. See M06 for activation timing.

## Working assumptions for design review

These assumptions guide the drafts only. Confirm them before relying on them in implementation.

- A1. A hospital can maintain an owner contact before that person has a login. Identity binding and pet linkage are separate.
- A2. Appointments and clinical entries reference a clinic-local pet. Whether a visit must have an appointment is undecided.
- A3. Appointment and vaccination events are candidate reminder sources. Neither trigger nor timing is approved.
- A4. A hospital and owner can exchange messages through a channel independent of the Phase 2 UI. The channel and identity checks remain open.

## Unresolved requirements

| ID | Decisions needed |
| --- | --- |
| Q1 | Which hospital fields are mandatory? How are first administrators invited, replaced or recovered? Who provisions the first SUPER_ADMIN? |
| Q2 | Which actions and fields can each role access? Can users belong to multiple clinics or hold multiple roles? Who manages staff and audits? |
| Q3 | What starts a trial, what units and limits apply, and which timezone and boundary determine expiry? Are extensions allowed? |
| Q4 | What are prices, currencies, payment evidence, reviewer authority, activation, renewal, lapse, rejection and cancellation rules? How is service restored from read-only mode? |
| Q5 | How are owner identities and links verified, revoked or transferred? Are shared pets allowed? Which profile fields, duplicate checks and owner views are required? |
| Q6 | What are scheduling hours, durations, staff allocation, conflict, cancellation and rescheduling rules? |
| Q7 | Which clinical fields, signatures, amendment permissions, vaccine details and due-date rules apply? |
| Q8 | Which reminder events, channels, consent rules, languages, quiet hours, retries and failure handling apply? |
| Q9 | Who may initiate or join conversations? How do owners reply in Phase 1? Are attachments, read receipts or moderation required? How should incoming messages and queued sends be handled during read-only periods? |
| Q10 | Which jurisdictions, data residency, retention, deletion, recovery objectives, hosting targets and service levels apply? |

Record approved answers here and update dependent contracts, tests and [milestones](10-DEVELOPMENT-ROADMAP.md). Unresolved behavior is not permission to broaden access.

## M02 implementation assumptions

- Trial duration is expressed by explicit start and end instants. Trial and active subscription windows include the start and exclude the end, using the database statement time. No automatic renewal, grace period or timezone calculation is implied.
- An active clinic administrator can submit evidence for an existing pending subscription while read-only. Evidence submission does not verify a payment, change the trial or activate a term. M06 specifies the review and activation workflow below.
- Each profile has at most one staff role per clinic. Membership in another clinic requires a separate assignment. Initial roles are assigned only during onboarding or by trusted provisioning. The initial write scope is a single display setting. See [access matrix](05-SECURITY-RBAC.md).

## M04 reporting assumptions

- Active hospitals have a current trial or active subscription term. Start times are inclusive and end times exclusive. The access chart counts each hospital once, prioritizing subscriptions over trials. Trial counts and the expired trial filter describe trial dates independently, so a paying hospital may have an expired trial.
- Active paid subscriptions count each current active term with at least one verified payment once. Pending payments count individual submissions.
- Verified revenue sums all recorded verified payments by currency, including past terms. No exchange rates are assumed. Payments may omit both amount and currency. Verified payments missing these fields are counted separately and excluded from sums.

### Open decisions

Confirm whether historical payment amounts should be backfilled and whether revenue needs a reporting period. No amounts are inferred from plan names or billing intervals.

## M06 implementation assumptions

A named option represents one interval. Prices are positive with up to four decimal places and a three-letter uppercase currency code. Availability changes affect new requests. Existing quotes and subscriptions keep their recorded prices. Legacy unpriced payments require reconciliation and resubmission before approval.

Approval starts coverage immediately in the absence of paid coverage, even during a trial. Renewals append to the latest active term end. Use calendar months and years in UTC. Each approval creates one effective term from the pending request. Rejection cancels only the pending term. Trial extensions set an absolute future expiry. Remaining days round partial days up. The UI displays expiry continuously.

Open decisions include approved prices, currencies, instructions, evidence retention and scanning, treatment of unused trial time and handling of historical unpriced records. Pending payment counts include interrupted uploads.

## M08 staff assumptions

First name, last name, email and a hospital role are required for an invitation. Telephone, photo, professional registration and veterinarian specialization are optional. Editing a membership changes only its hospital-specific fields. The account holder controls the login email. Correct a pending invitation by cancelling and reissuing it. Pending assignments remain until cancelled or accepted. Auth link expiry and rate limits apply separately. No automatic assignment expiry or custom permission model was specified.

## M09 directory assumptions

Owner names and pet name and species are required. A patient always has a primary owner. Unknown demographic and contact fields may be omitted. Weight uses kilograms. The measurement date is required with a weight. Estimated age is free text with units and cannot accompany a known birth date.

Within a hospital, email matches ignore case and primary phone matches ignore punctuation. Archived owners participate. Shared household contacts require an explicit duplicate override. Consent defaults to false. Recording consent requires a preferred channel and matching contact detail. No communication is sent.

Archiving does not cascade. Existing links to archived owners are retained, and new links require an unarchived owner. Restore before editing. Dashboard counts exclude archived records. Owner identity verification, consent retention, photo cleanup and document workflows remain open.

## M10 scheduling assumptions

Configure hospital hours and each veterinarian’s weekly shifts before booking. The initial timezone is UTC. All eight appointment types begin at 30 minutes with the VetPulse primary colour. Hospital Admins can change these defaults. Slots fit a single hospital-local day. Breaks and leave block booking. Nonexistent local starts and visits that span offset changes are rejected. PostgreSQL selects the standard-time occurrence for ambiguous fall-back starts.

Scheduled visits may be confirmed, checked in, cancelled or marked no-show. Confirmed visits may be checked in, cancelled or marked no-show. Checked-in visits may start or be cancelled. In-progress visits may complete. Completed, cancelled and no-show visits are terminal. Walk-ins start checked in and follow regular availability rules. Dashboard day counts use the appointment start date in the hospital timezone.

## M11 consultation assumptions

A consultation may be standalone or linked to one checked-in, in-progress or completed appointment. The original author owns amendments. Each draft save preserves a snapshot. Finalization records the first finalization timestamp, and amendments append complete replacement snapshots with a required reason. Appointment status is updated explicitly using the appointment workflow. Prescription entries store values supplied by the veterinarian. Clinical attachments accept PDF, PNG and JPEG up to 10 MiB. Validated files staged before a failed or abandoned save require a future cleanup workflow.

## M12 vaccination assumptions

No catalogue products or species schedules are seeded. Veterinarians approve active catalogue rules before intervals are used or schedules created. Species matches the catalogue value after case and whitespace normalization. A veterinarian can record external doses and override a calculated date with a reason. Routine intervals use PostgreSQL calendar days, weeks, months or years. Completing a scheduled dose requires linking that schedule explicitly. A completed schedule is preserved when its source record is corrected.

Eligible patients are active pets with at least one schedule that is neither cancelled nor marked not applicable. A patient is up to date when no open dose is due today or overdue. Upcoming includes tomorrow through day 30 in the hospital timezone. The 7-, 14- and 30-day counts are cumulative dose counts. Monthly trends count administrations by their latest version's administration month. Certificates are clinic summaries with printable PDF output. Regulatory recognition requires separate verification.

## M13 reminder policy

Initial rule offsets are -14, -3, 0 and +7 calendar days. Each hospital enables the rules it wants and chooses offsets and local times. The worker generates today's through the next seven local days of work for active vaccination schedules. There is no automatic backfill after a missed day. Jobs generated ahead of time can be deferred by quiet hours. Quiet hours may cross midnight and equal start and end times mean no quiet window.

Automated reminders target the active primary owner. Existing general consent and an explicit opt-in for the preferred channel are both required. An exact language template is required. Email uses the owner's email, and SMS and WhatsApp use the owner's primary telephone. Push supports synthetic tests and has no real device destination in Phase 1. Missing optional appointment and veterinarian data render empty. Completed, cancelled and non-applicable schedules are excluded, and workers recheck queued schedules, rules, consent and entitlement.

Mock acceptance results in SENT. Only a confirmed callback or explicit mock delivery simulation results in DELIVERED. A transient failure uses exponential backoff with up to four automatic attempts. One authorized retry permits one further attempt. Limits are 20 attempts per hospital per minute and 10 mock test requests per hospital per hour. Operational history defaults to 90 days of detail retention. Consent history and minimal queue status remain available.

## M14 messaging decisions and assumptions

Hospital Admins, receptionists and vets share the clinic inbox. Assignment tracks responsibility. Owners have no Phase 1 inbox access. Notes remain staff-only.

Pending provider-specific requirements, incoming messages require a signed verified identity plus the current contact for association. Staff can review, annotate and archive unmatched threads. Manual identity overrides are disabled. A verified reply reopens a pending conversation. Resolved and archived conversations keep their history and require explicit reopening for outbound messages. Read state changes when an individual marks displayed inbound messages as read. An expired clinic cannot send, mark read or ingest new messages. The sender must retry deferred webhook deliveries.

The mock service applies M13 consent and quiet hours to direct replies. Quiet hours block sending instead of deferring a manual message. Quick replies are editable starting text. Live provider limits, retention, media scanning and unmatched identity verification procedures remain open.
