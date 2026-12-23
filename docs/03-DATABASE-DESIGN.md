# 03 · Logical database design

## M17 regression changes

The three M17 migrations add RLS on trial_changes and staff_invites, index verified owner lookups and pending requests, and use live membership subqueries for the directory and appointment policies. The private payment_intakes table serializes retries by UUID and binds clinic, payment and submitter by composite foreign key. Existing intake logic runs behind the new public wrapper. The original three-argument invocation remains supported through a default UUID. No hosted migration was performed.

Proposed PostgreSQL model for review. Names and fields illustrate relationships, not a migration. The M02 section below identifies the implemented subset.

## Entities

Each tenant row carries `clinic_id` referencing `clinics.id`. Each entity has its own identifier unless a composite key is indicated. Auth identities and platform grants are global.

| Entity | Principal fields and relationships |
| --- | --- |
| clinics | id, display name, configured trial duration, trial start and end instants |
| platform_grants | Auth user ID and platform role. Separate from clinic assignments. |
| memberships | Clinic, Auth user ID, staff role and assignment state. Role multiplicity is undecided. |
| subscriptions | Clinic, monthly or yearly term and effective period. Activation rules pending. |
| payments | Subscription reference, verification state, reviewer identity and review time |
| owners, pets | Clinic-local directory entries. Owner contact details are distinct from login identity. |
| owner_identities, pet_owner_links | Bind an authenticated user to an owner and an owner to a pet. Record verification evidence references, actor and time. Require a currently verified chain for OWNER access. |
| appointments | Pet reference, scheduled instant and approved scheduling details |
| medical_records, record_versions | Stable pet record ID with ordered versions. Each version contains content, author, recorded time and predecessor for amendments. |
| vaccinations | Pet, vaccine identification and administration date. Reference versioned clinical content for correction history. |
| reminders, delivery_attempts | Source event and occurrence, recipient, scheduled time, deduplication key and attempt outcomes |
| conversations, participants, messages | Tenant thread, optional pet context, participant identities, sender, body, timestamp and external event reference if applicable |
| audit_events | Actor, action, target type and ID, timestamp and applicable clinic. Global actions may lack clinic context. |

## Proposed integrity and query plan

- Give tenant parents a unique pair `(clinic_id, id)`. Use composite foreign keys for every tenant relationship. For example, an appointment's `(clinic_id, pet_id)` must match a pet in that clinic. Prevent reassignment by updating clinic IDs.
- Enforce unique version numbers per clinical record. Serialize concurrent amendments and reject stale predecessors. Preserve earlier versions and avoid cascading deletion of clinical or audit history.
- Use explicit source references for approved reminder types. Uniquely identify each logical dispatch per clinic, event occurrence, recipient and channel. Store repeated attempts separately.
- Index memberships by user and clinic, links by owner and pet, appointments by clinic and time, history by clinic and pet, messages by thread and time, and pending reminders by due time. Validate with representative query plans.
- Store instants with time zones and preserve calendar dates where time is unknown. Calendar boundaries and required domain fields await [decisions](07-BUSINESS-RULES.md).

## Change control

Version schema, constraints, functions, grants and RLS together in migrations. Test fresh installs and upgrades with synthetic records in two clinics. Verify invalid references and unauthorized access fail independently. Review data preservation and recovery before destructive changes. See [deployment](09-DEPLOYMENT.md).

## M02 physical schema

The three migration files under `supabase/migrations` are authoritative for the first nine tables. Other entities above remain proposals.

- `profiles.id` is the Supabase Auth UUID. An active `platform_admins` record grants SUPER_ADMIN. No application role is stored on the editable identity.
- `clinics.id` anchors membership, display settings, subscriptions, payments and tenant audit records. One settings row and one membership per user per clinic are enforced by uniqueness. A disabled membership preserves payment attribution.
- `subscription_plans` is a global monthly or yearly catalog. A subscription records explicit effective instants and a status. Composite payment references bind both the subscription and submitting membership to the same hospital. The database checks review metadata and separates reviewer from submitter. Clients have no review or activation grants.
- `audit_logs` records append-only events for API purposes. The actor is an Auth identity when available. Global changes have no clinic reference. No clinical or evidence payload is copied into logs.

All application tables use UUID identities, creation and update timestamps and RLS. Timestamp triggers preserve creation time and reject identity or tenant reassignment. The indexes support user membership lookup, active terms, payment relationships and audit history. See the [security matrix](05-SECURITY-RBAC.md).

## M06 migration details

`20261221000700_billing.sql` adds commercial fields to subscription_plans, freezes option and pricing fields on subscriptions, and adds payments.rejection_reason. It restricts manual review to a service-only transaction and stores append-only trial history in the unexposed private schema. `20261221000800_evidence_status.sql` exposes visible uploaded payment IDs through an invoker function subject to Storage and payment RLS. Neither migration assigns prices to legacy records.

## M08 staff records

`20261221001000_staff.sql` adds hospital-specific staff_info and invitation provenance to clinic_members. The existing unique clinic/user pair prevents duplicate memberships. Legacy records use the profile display name until an administrator supplies separate names. Photos are optional inline PNG or JPEG data, limited in the UI to 250 KiB and omitted from directory results. Joined date is membership creation time.

Pending assignments reside in vetpulse_private.staff_invites. A hospital has at most one pending offer per normalized email and known recipient. Only acceptance creates an active membership. Cancellation or acceptance removes the pending row. `20261221001100_staff_audit.sql` records before and after role and activation state alongside actor, clinic, action, target and time. Contact fields and photos are excluded from transitions.

## M09 directory schema

`20261221001200_patient_directory.sql` adds three RLS-protected tables. IDs are database-generated UUIDs. Each parent has a unique (clinic_id, id) pair. All three tables record creation and update times.

- pet_owners holds names, contact and emergency details, preferred channel, consent and its last change time, notes, optional private photo path and archival state. The directory has no Auth identity binding.
- pets holds demographics, either a birth date or estimated age when known, markings, the latest weight in kilograms with measurement date, microchip, sterilization status, allergies, notes, patient status, photo path and archival state.
- pet_owner_links has one row per (clinic_id, pet_id, owner_id). Both foreign keys include the tenant. A deferred foreign key from the pet back to its primary link enforces exactly one primary contact at commit. Link changes and record updates share a transaction.

Indexes cover tenant names, contact matching, link traversal, photo references and patient activity. Archival preserves links and references. Consent changes update consent_changed_at. Audit entries record actor, tenant, target, action and time without copying profile fields. The activity tab shows registration and patient updates, including edits to ownership and archive state.

`20261221001300_patient_summary.sql` adds non-archived pet and owner counts, the five newest non-archived patients and species totals to clinic_dashboard.

## M10 scheduling

The scheduling migration adds appointments, appointment types, status history, weekly schedules and unavailable periods. Composite tenant keys constrain all appointment references. Booking validates active patient-owner linkage at write time. Historical appointments retain their original patient and owner references. GiST exclusion constraints protect overlapping vet and patient time ranges, including concurrent transactions. Cancelled and no-show visits release the slot. Appointment writes and schedule configuration serialize per hospital. UTC instants are stored as timestamptz. Hospital settings store the IANA timezone. Status transitions and audit entries are recorded in the same transaction as the change.

## M11 clinical records

Migration 20261221001600 adds a longitudinal medical record identity scoped to the clinic and patient. An optional appointment reference has a tenant-scoped unique constraint. Each save appends an immutable medical_record_versions row with an ordered revision. Diagnoses, structured prescriptions, vitals and attachments are children of a version with composite foreign keys. The record head carries status, current revision and the original finalization timestamp. The clinical transaction locks the record, checks the expected revision, writes all dependent rows and advances the head. Row mutations emit audit metadata without copying clinical text. The private clinical-files bucket stores attachments independently of the clinical transaction.

## M12 vaccination records

Migration 20261221001700 creates vaccine_catalog, vaccination_schedules, pet_vaccinations, vaccination_record_versions and vaccination_certificates. The administration identifies the patient, vaccine, veterinarian and optional appointment. Unique tenant, appointment and vaccine keys prevent replay for that product. Finalization and corrections append complete snapshots while advancing the revision on the administration row. Composite tenant keys bind references. Audit entries record changes without copying clinical payloads.

Migration 20261221001800 adds a due-date preview and separates the source administration that generated a schedule from the administration that fulfils it. The due index supports future reminder queries. Documents use the private vaccination-documents bucket. Certificates retain a snapshot of the hospital, patient, primary owner and current administration versions.

## M13 notifications

Migration 20261221001900 creates six tenant-scoped notification tables. Templates use clinic, channel and language. Preferences use clinic, owner and channel, with at most one preferred channel. Rules use clinic and rule code. Queue idempotency uses clinic, owner, channel, reminder rule, pet, vaccine and due date. Including the pet and vaccine keeps separate vaccination cycles distinct when the same owner receives reminders for multiple pets or vaccines.

Queue status changes use row-level locks, expiring claim tokens and atomic dispatch reservation. Claiming uses FOR UPDATE SKIP LOCKED. Attempts and operational events record provider outcome and queue reference. Message text and contact destinations are rendered from current records immediately before dispatch and are kept out of queue, audit and attempt history. Cron applies each clinic's configured retention to operational event rows and terminal attempts. Consent changes and minimal queue identity and status remain for history and deduplication.

Migration 20261221002000 installs scheduled dispatch and retention jobs. Migration 20261221002100 tracks whether the single manual retry was used independently of the automatic attempt ceiling. Local or hosted job activation depends on a worker URL and secret stored in Vault. The migration stores no credentials.

## M14 hospital inbox

Migration `20261221002200_inbox.sql` adds seven RLS tables. Conversations store one channel, optional verified owner context, optional linked patient, status and current assignee. Unmatched conversations have a sender for review and no directory link. Composite clinic keys protect relationships. The start and delivery functions validate current pet ownership without preventing subsequent directory link changes.

Conversation participants record staff involvement. Conversation assignments preserve each transfer. Messages distinguish INBOUND, OUTBOUND, NOTE and ACTIVITY. Only outbound rows may carry delivery state. The message trigger updates the parent timestamp for Realtime, records delivery events and writes content-free audit entries. Read receipts are unique per staff member and inbound message. Message attachments reference immutable private object paths. Indexes cover matching, recent activity, thread order, delivery events and outstanding work.

Inbound processing serializes per clinic, deduplicates by clinic and provider/channel ID and chooses the latest open or pending thread for the same owner, channel and patient context. New unmatched events receive separate review threads. The worker uses row locks, a two-minute lease and an attempt number to reject stale results. The message UUID is the provider idempotency key.

## M15 report calculations

Migration `20261221002300_reports.sql` adds time-range indexes for appointments, registrations and consultations, a thread-based message index and a partial index for verified payments. Reporting RPCs check the live session and clinic role before reading privileged data. Reports return aggregates and use half-open timestamp ranges between inclusive local date endpoints. Current snapshots use the query time. A missing denominator returns null.

| Report | Calculation |
| --- | --- |
| Patients | Directory totals include archived rows. New registrations count creation dates in the period. Active and archived use the directory archive flag. Breed is grouped within species. Known age uses birth date and today's hospital date. Estimated ages remain a separate category because the source is free text. A returning patient has a completed appointment in the period and an earlier completed appointment in the caller's appointment scope. |
| Appointments | Start time determines inclusion and the hospital's local start hour. Completion rate is completed divided by all matching appointments. Utilization is the duration of non-cancelled and non-no-show bookings inside available time divided by available time. Available time intersects weekly clinic and veterinarian hours and subtracts breaks and leave. The current schedule models historical availability because schedules have no effective dating. |
| Clinical | The veterinarian's own records created in the period count as consultations. Finalized and amended are complete. Diagnoses count distinct finalized or amended consultations using confirmed entries in their latest versions. Labels require three matching consultations. Upcoming follow-ups use the latest completed version and count dates from today through 30 days ahead. |
| Vaccinations | Reuses M12 eligibility, patient status and local-calendar dose rules. Percentage is current divided by eligible. The report uses the current snapshot and M12's latest 12 recorded vaccination months. Upcoming schedule details group upcoming doses by date, species and vaccine. |
| Communications | Notifications are grouped by creation date and channel. Delivered divided by delivered plus failed is the terminal delivery rate. Sent without confirmation is excluded. Mock results and provider-unassigned rows are labeled separately. Response time averages the first inbound to first subsequent accepted outbound composition time for threads first contacted in the period. This includes mock replies. Conversation status and personal unread counts are current snapshots. |
| Staff | Activity counts tenant audit entries by staff actor and timestamp. Membership counts use the current roster. Audit activity measures recorded actions. |
| Platform | Hospital registrations use creation date in UTC. Trial conversion is the share of hospitals with a trial starting in the period that have any verified payment by report time. Verified receipts sum on review date by recorded currency. Missing amount or currency is counted separately. Current recurring revenue counts verified paid terms covering report time at frozen monthly price or annual price divided by 12. ARR is 12 times unrounded MRR. Subsequent verified payments for a hospital are renewals, grouped by review month. Expired subscriptions count ended active-status terms, including superseded historical terms. |

## M16 owner data

Migration `20261223000100_owner_api.sql` adds seven private RLS tables. owner_grants ties an account to a specific directory link with proof, verifier and timestamp. Deleting the link cascades the grant. owner_scope excludes archived contacts. owner_settings and owner_devices belong to an identity across hospitals. owner_releases contains only approved text bound to a source revision. owner_requests retains the tenant, exact patient, contact, requester, vet, type and eventual booking. One pending request per patient and instant is allowed. owner_limits serializes per-account operations. owner_receipts stores the mutation fingerprint and public result for replay. Receipts persist until an operational retention policy is established. Never use this table as a public history feed.

Approval calls book_appointment within the transaction. The shared term check uses notification_eligible for existing staff writes and new tenant writes. Personal account controls do not change tenant records. No historical clinical version is modified. The generated client declarations for new RPCs were maintained manually pending a full Supabase regeneration.
