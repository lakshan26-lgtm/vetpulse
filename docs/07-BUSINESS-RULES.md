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

An active trial or subscription does not confer role permissions. A submitted payment is not proof of manual verification. The requirements do not specify when a verified payment activates service.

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
- An active clinic administrator can submit evidence for an existing pending subscription while read-only. Evidence submission does not verify a payment, change the trial or activate a term. Review authority and activation workflow remain open under Q4.
- Each profile has at most one staff role per clinic. Membership in another clinic requires a separate assignment. Initial roles are assigned only during onboarding or by trusted provisioning. The initial write scope is a single display setting. See [access matrix](05-SECURITY-RBAC.md).
