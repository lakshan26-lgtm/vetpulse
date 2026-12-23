# 04 · Shared API specification

Proposed contract for web and future mobile clients. Routes are logical paths relative to a Supabase Edge Functions API base. No endpoints are deployed. A listed operation does not grant a role permission.

## Common contract

- Use HTTPS, JSON and Supabase Auth bearer tokens. Derive the actor from the validated session. Treat `C` below as `/v1/clinics/{clinic_id}`. Validate the clinic and all nested identifiers on every request.
- Use opaque IDs, RFC 3339 instants with offsets and ISO calendar dates. Validate allowed fields on the backend. Reject client attempts to set trusted fields such as verification actor or role outside approved operations.
- Return `data` and a `request_id`. Lists accept `cursor` and `limit` and return `next_cursor` or null. Bind cursors to scope and filters. Order by a stable sort key and ID. Apply authorization before pagination.
- Accept `Idempotency-Key` for retried creates and actions. Scope keys by caller, clinic and operation. Recheck access before replay. Return the original result for matching input and conflict for changed input. Use `If-Match` with the current version for edits.
- Return 200 for reads and updates, 201 for creates and 202 for queued work. Error fields are `code`, safe `message`, `request_id` and optional field errors. Use 400 for malformed input, 401 for invalid sessions, 403 for denied actions or `CLINIC_READ_ONLY`, 404 for missing or concealed resources, 409 for conflicting operations, 412 for stale versions and 429 for throttling. Retry transient failures with backoff and the same key.
- Keep changes additive within v1. Review breaking changes under a new version and test existing client contracts before retirement.

## Proposed operations

Inputs are illustrative minimum concepts. Required fields and allowed projections depend on [open decisions](07-BUSINESS-RULES.md).

| Method and path | Input or filter | Result |
| --- | --- | --- |
| POST /v1/clinics | Hospital name, trial duration | Clinic ID and trial configuration |
| GET /v1/clinics | Authorized platform scope | Hospital summaries |
| POST C/first-admin | Identity reference | Assignment ID and state |
| GET C/access | Current session | Effective permissions and read-only indicator |
| GET C/subscriptions | Clinic scope | Term and effective period summaries |
| POST C/subscriptions | Monthly or yearly term | Subscription reference, without implied activation |
| POST C/payments/{id}/reviews | Manual review decision | Recorded outcome, reviewer and time |
| GET, POST C/owners or C/pets | Search or profile fields | Scoped list or new profile |
| GET, PATCH C/owners/{id} or C/pets/{id} | ID or allowed profile changes | Authorized profile and version |
| POST C/pets/{id}/owner-links | Owner ID | Link reference without automatic access |
| POST C/owner-links/{id}/verification | Approved proof reference | Verification outcome |
| GET, POST C/appointments | Time range or pet ID and scheduled time | Schedule or appointment |
| PATCH C/appointments/{id} | Approved scheduling changes | Updated appointment and version |
| GET, POST C/pets/{id}/records | Cursor or clinical content | History or original entry |
| GET, POST C/records/{id}/versions | Cursor or amendment content and predecessor | Version history or new version |
| GET, POST C/pets/{id}/vaccinations | Cursor or vaccine and date | Vaccination history or entry |
| GET C/reminders | Source or delivery state | Scoped reminder outcomes |
| GET, POST C/conversations | Cursor or participants and optional pet context | Thread summaries or new thread |
| GET, POST C/conversations/{id}/messages | Cursor or message body | Authorized messages or accepted reply |

Reminder dispatch is an internal scheduled operation. External callbacks require separate provider authentication and replay protection. Provider paths, payment intake and identity proof formats await decisions.

## Mobile contract example

A future owner client requests `GET C/pets/{id}` using a session and clinic context. The backend checks the verified link and returns only approved fields. After link revocation the same request returns 404 under the proposed concealment policy. Test this with an API client during Phase 1. No mobile screens are required.

## Implemented M03 access operation

Call `supabase.rpc('my_access')` with the authenticated session. The function accepts no parameters. It returns the caller's account state, display name, platform flag, reserved owner flag and active memberships with clinic ID, hospital name, staff role, entitlement and expiry. A caller without memberships receives a status row with null clinic fields. Disabled and expired sessions receive no role or clinic details. The browser treats transport failures as unavailable access and HTTP 401 as expired. The RPC projects access for navigation. Table and storage policies still authorize each operation independently.

## M04 reporting RPCs

Call through the authenticated Supabase client. Response contracts are in `packages/validation/src/platform.ts`.

- `platform_dashboard()` returns aggregate counts, currency totals, unpriced verified payment count, five latest registrations, five soonest expiring active subscription terms and eight recent audit events.
- `platform_hospitals(search_text, state_filter, sort_by, page_number)` returns a filtered count and up to ten hospitals per page starting at page 1. Search by name or ID. Filters are `all`, `trial`, `subscription`, `read_only` and `expired`. Sort by `newest`, `oldest`, `name`, `name_desc` or `trial_end` with ID as tie-breaker.
- `platform_hospital(hospital_id)` returns hospital and trial information, subscription terms and enabled administrators’ display names. Successful reads create a VIEW audit event.

## M06 billing

- Authenticated RLS reads cover plans, clinics, subscriptions and payments. Super Admin may insert plans or update commercial fields. Term is immutable. Use the previous updated_at as an optimistic update filter.
- `extend_trial(tenant, until_time)` accepts an absolute expiry later than both the current expiry and database time. Old and new values, actor and time are retained in vetpulse_private.trial_changes.
- `start_payment(tenant, option_id, quoted_at, request_id)` requires the displayed plan updated_at. Send one UUID per submission and reuse it on retry. Matching retries by the same admin in the same clinic return the existing payment ID. A changed quote or option with that key is rejected. Legacy calls omitting the UUID receive a new key each time. Intake snapshots name, interval, price and currency, creates a pending term and returns a payment UUID. Upload once through Storage under the existing private evidence path. `uploaded_payments()` returns visible IDs with evidence.
- POST `/functions/v1/review-payment` with the signed-in bearer token and JSON fields payment_id, approve and reason. Rejection requires a nonblank reason. Success returns `{"ok":true}`. Refresh before retrying any failed decision. Only the Edge backend can call the service-only review_payment transaction.

## M07 hospital summary

Call `clinic_dashboard(tenant uuid)` with the selected clinic ID. The result contains `vets` (active VET memberships with enabled, non-deleted, unbanned accounts), `trial_days` (positive remaining 24-hour periods rounded up during the trial, otherwise zero), `has_logo` and `activity`. Activity is null for veterinarians and an array of topic, action and at for administrators. The caller uses `my_access()` for entitlement, expiry, hospital and profile names. Both summaries refresh every 30 seconds. The current date and expiry display use the browser timezone. Database time determines access.

## M08 staff

Authenticated RPCs `staff_directory(tenant)` and `staff_photo(tenant, staff_id)` require an active administrator in that hospital. Filtering, sorting and ten-row pages operate over the returned directory. Photos load on demand. `my_staff_invites()` returns matching verified offers with hospital name, tenant, ID and assigned role.

POST `/functions/v1/staff` with the session bearer token and JSON fields tenant, operation and fields. Invite requires first, last, email and role. Optional fields include telephone, specialization, registration and photo. Edit requires a membership ID and updated details. Activate and deactivate use membership ID. Resend, cancel and accept use invitation ID. Operations use lowercase names. Responses carry a code. Handle duplicate and last_admin conflicts, denied access and delivery failures separately.

Only the service can invoke manage_staff. Auth email delivery occurs after the database transaction. Pending means awaiting acceptance and does not guarantee delivery. Resend resolves the stored address server-side.

## M09 directory contracts

Use the authenticated Supabase client. Read pet_owners, pets and pet_owner_links with a clinic_id filter and optional record ID. The directory fetches selected summary columns in ranges and paginates ten matching results locally. Profile queries load full fields on demand.

- `save_directory(tenant, kind, details, owners, new_owner, allow_match)` returns the new or updated UUID. Use kind `owner` or `pet`. Send the complete editable fields, plus id and updated_at on edits. A stale version requires reloading. Omit unknown optional values or use null. For pets send the full owners UUID array and a primary_owner_id among those IDs. An optional new_owner object inserts another owner in the transaction. Leave primary_owner_id null to make this new owner primary. A failure rolls back the directory transaction.
- `possible_duplicate` signals an email or primary phone match. Review the contact before retrying with allow_match true. No automatic merging occurs.
- `archive_directory(tenant, kind, record_id, archive)` changes visibility. Pass false to restore.
- `patient_history(tenant, patient)` returns event and occurred in descending order. No raw audit records or identities are exposed.

Stage PNG or JPEG files up to 2 MiB in private directory-photos at `<clinic UUID>/<random UUID>.png` or `.jpg`. Send the object path as photo. Download attached images through authenticated Storage. The upload precedes the record transaction. Failed submissions or replacements can leave inaccessible, unreferenced objects. Retention and cleanup policies are pending.

## M10 scheduling contracts

Use the authenticated Supabase client. All dates in calendar requests are hospital-local ISO dates.

- calendar_entries takes tenant, first_day, last_day and optional patient. Both date boundaries are inclusive. Reads honor appointment RLS.
- calendar_vets returns visible resource names and availability for booking. Read types, weekly hours and leave using tenant-filtered RLS queries.
- appointment_slots takes tenant, veterinarian, day_date, duration in minutes, patient and optional editing ID. Suggested local starts use 15-minute steps. Booking rechecks availability.
- book_appointment takes tenant and details, including patient, owner, vet, type, local_start, duration, reason, priority, notes and walk_in. Use pet_id, owner_id, vet_id and type_id for references. Include id and updated_at to edit. Returns the appointment UUID. PostgreSQL error 23P01 signals overlap.
- change_appointment_status takes tenant, booking, version_at, next_status and optional reason. Cancellation requires a reason.
- configure_calendar takes tenant, operation and details. Supported operations are timezone, type, hours, leave, remove_hours and remove_leave. Configuration changes that invalidate existing future bookings are rejected.

## M11 clinical contracts

Use the authenticated Supabase client. Read medical_records and medical_record_versions by clinic, record, patient or revision. Fetch diagnoses, prescriptions, vitals and attachments by version ID. Clinical reads are limited to vets in the selected clinic.

Call save_medical_record with tenant, record_key, expected_revision, patient, appointment, operation and content. Use null record_key and revision zero for a new consultation. For edits, supply the existing key and current revision. Content contains soap, diagnoses, vitals, prescriptions, attachments, follow_up and reason. Operation is draft, finalize or amend. The response is the record UUID. An amendment requires a reason. Finalization requires a chief complaint. Reload after stale_record. An appointment may have one consultation, and a duplicate returns SQLSTATE 23505.

Stage files in clinical-files at a clinic UUID and random object UUID separated by a slash. Send path, filename and category in the snapshot. The existing appointment status RPC remains the separate status workflow.

## M12 vaccination contracts

- vaccine_catalog_save accepts tenant, details and approve. Hospital Admins create or edit details. Veterinarians approve active entries. Changes to species, interval or booster requirements clear approval.
- vaccine_schedule_save accepts tenant, patient, vaccine, due, operation and optional task. Veterinarians create schedules with SCHEDULED and close them with CANCELLED or NOT_APPLICABLE.
- vaccine_due_feed accepts tenant and returns paginatable schedule IDs, patient and vaccine IDs, due dates, statuses and relative days. Status reflects the hospital-local date. No delivery is scheduled.
- vaccine_due_preview accepts tenant, vaccine and administered. Returns a date using the approved catalogue interval or null.
- vaccine_record_save accepts tenant and details. Supply pet_id, vaccine_id, administered, dose and batch plus optional fields, linked appointment and schedule_id. A next_due value that differs from the calculation requires override_reason. Corrections require id, current revision and amendment_reason. The function returns the record UUID.
- vaccine_compliance returns eligible, current, upcoming, overdue, today, within7, within14, within30, species and months. issue_vaccination_certificate snapshots current records and returns its reference UUID.

Version and certificate reads require clinical access. Supporting documents are staged as PDF, PNG or JPEG in the private vaccination-documents bucket under the clinic UUID and a random UUID.

## M13 notification contracts

Authenticated Hospital Admins read clinic-scoped notification settings, queue summaries, attempts and consent logs. Queue selects must name public columns rather than request claim token or lease fields. configure_notifications accepts tenant, operation and details. Operations are template, rule, preference and settings. Save channel and language templates with supported double-brace variables. Channel opt-in, preferred channel and quiet hours are stored per owner. manage_notification accepts tenant and operation, with channel for test or job for retry. Both writes require current entitlement.

notification_monitor returns aggregate volumes, statuses, provider mode, last attempt time and failure categories for Super Admin. It exposes neither destinations nor message text.

Worker RPCs require the service role. generate_notifications prepares due and upcoming jobs, claim_notifications returns IDs and claim tokens, prepare_notification returns a currently authorized payload or null, and finish_notification records acceptance or failure. confirm_notification_delivery makes an accepted mock receipt delivered. Pruning removes operational detail according to hospital retention settings.

The Edge Function handles POST requests. Worker invocation requires its own bearer secret. The webhook validates HMAC-SHA256 over the original timestamp, a dot, and raw body, with a five-minute timestamp tolerance. A valid delivered callback for an accepted mock receipt is idempotent. Future adapters must validate provider-specific signatures and map accepted receipts before enabling external traffic.

## M14 messaging contracts

Staff clients read conversations, messages, message_attachments, message_read_receipts, conversation_assignments, conversation_participants and message_delivery_events with a clinic_id filter. Subscribe to public.conversations Postgres Changes with the same tenant filter and refresh authorized queries on change or reconnect. The web client also polls every 30 seconds. `inbox_staff(tenant)` returns active staff UUIDs and labels.

Call `inbox_action(tenant,operation,payload)` with an authenticated session. Success returns the conversation UUID. All actions except start require a thread UUID in the payload.

| Operation | Other payload fields |
| --- | --- |
| start | owner UUID, optional linked pet UUID, channel EMAIL, WHATSAPP, SMS or IN_APP |
| assign | staff user UUID, omit to clear |
| status | status OPEN, PENDING, RESOLVED or ARCHIVED |
| note | body and a client-generated request UUID for deduplication |
| send | body, request UUID and optional path in inbox-files |
| retry | failed outbound message UUID as message |
| read | seen array of displayed inbound message UUIDs |

Reuse the same request UUID on network replay. Upload one JPEG, PNG or PDF up to 5 MiB at `<clinic UUID>/<random UUID>.<jpg|png|pdf>`. Mock SMS permits 160 characters and no files. WhatsApp permits 1024 characters. Email and internal notes permit 4000 characters. Internal notes are text only. In-app conversations reserve the channel for Phase 2 and support staff notes only. Dispatch checks general consent, M13 preferred channel opt-in, quiet hours, current contact and patient link. A failure requires staff review and explicit retry.

### Mock webhook and worker

POST JSON to `/functions/v1/notifications/incoming` with clinic UUID, id (provider reference), channel, sender, body and optional verifiedOwner and pet UUIDs. Send Unix seconds in x-notification-timestamp and hex HMAC-SHA256 over timestamp, a dot and raw JSON in x-notification-signature. Configure a distinct server-only INBOX_WEBHOOK_SECRET. Requests outside five minutes or failing verification return 401. Successful ingestion and duplicate replay return 204. Processing errors return a generic 500 for provider retry. No inbound media adapter is enabled.

The M13 authenticated worker calls service-only inbox_claim and inbox_finish for up to ten messages per invocation. The mock adapter defaults to SENT on acceptance. Use NOTIFICATION_MOCK_RESULT=delivered for simulated delivery or transient_error to exercise manual retry. Cron requires M13 Vault configuration. No paid transport is configured.

## M15 reporting

- `reporting_context(tenant)` returns the hospital name, IANA timezone, caller role and permitted filter options. Pass null for the Super Admin platform context.
- `report_metrics(tenant, report, first_day, last_day, vet?, species_filter?, appointment_type?, status_filter?)` returns rows with series, label and numeric value. Report values are overview, patients, appointments, clinical, vaccinations, communication, staff and platform. Use null tenant only with platform. Both dates are inclusive and the maximum range is 366 days. Appointment filters apply to appointment sections and species also applies to patient and clinical sections.
- `report_vaccine_schedule(tenant, page_offset, page_size)` returns sorted aggregate upcoming doses by date, species and vaccine with bounded pagination. It uses the M12 30-day upcoming window.

Hospital Admins can read operational aggregates. Vets can read patient, vaccination and scoped appointment summaries, plus aggregates of their own clinical work. Communication and staff reports are Hospital Admin only. Receptionists, owners and unnamed roles have no report grant. Read-only hospitals retain existing access. The platform RPC exposes subscription and hospital measures across tenants. It contains no patient queries.

CSV quotes every value and neutralizes spreadsheet formulas in text. Print and PDF use a printable HTML document and the browser's Save as PDF option. Both outputs use the authorized displayed report result, the selected filter metadata and the current upcoming schedule page when applicable.

## M16 verified owner REST API

These implemented routes supersede the earlier proposed owner examples. Use [OpenAPI 3.1](openapi.yaml) for exact strict request and response models, and the [integration guide](11-MOBILE-API-GUIDE.md) for account setup and deployment. The logical base is `/api/v1/owner`. Supabase serves it under `/functions/v1/api/v1/owner`. Incompatible changes require a new path version and client schema. Existing web RPC contracts remain available.

| Method | Relative path | Required scope and result |
| --- | --- | --- |
| GET, PATCH | /profile | Active verified owner. Read or change account displayName with updatedAt. |
| GET | /hospitals | Linked hospitals and time zones |
| GET | /hospitals/{id}/booking-options | Linked hospital vet labels and appointment types |
| GET | /pets | Verified patients with archive status |
| GET | /pets/{id} | Verified patient name, species and archive status |
| GET | /pets/{id}/vaccinations | Vet-approved current vaccination summaries |
| GET | /pets/{id}/medical-records | Vet-approved finalized or amended summaries |
| GET | /appointments | Verified patient and exact booking contact |
| GET | /appointments/{id} | Same scope, status and times only |
| POST | /appointment-requests | Active patient and hospital term. Supply petId, typeId, vetId, startsAt and reason. Returns pending request. |
| GET | /notifications | Verified recipient and pet due dates |
| GET | /conversations | Verified pet and contact in nonarchived in-app threads |
| GET, POST | /conversations/{id}/messages | Owner-visible messages. Send body only to writable open or pending threads. |
| GET, PATCH | /preferences | Account push opt-in and updatedAt |
| POST | /devices | Register, refresh or deactivate own device |
| DELETE | /devices/{id} | Remove own device with matching updatedAt |

Require Auth bearer and publishable apikey. For each mutation use JSON up to 32 KiB and a UUID Idempotency-Key. Unknown fields are rejected. Collection GET supports clinicId, inclusive since, limit (1–100, default 25), sort (asc by default or desc) and opaque cursor. Order is updatedAt then UUID. Timestamps require an offset. POST returns 201, other successes 200. Responses include X-Request-Id and disable caching.

Example GET /pets response

```json
{"requestId":"7671ed7a-9d22-42dd-8450-fe420c612c71","data":{"items":[],"nextCursor":null}}
```

Example PATCH /preferences body

```json
{"push":false,"updatedAt":"2026-12-23T10:45:32.256336Z"}
```

Errors use `{"requestId":"7671ed7a-9d22-42dd-8450-fe420c612c71","error":{"code":"not_found"}}`. Codes are 400 invalid_request, 401 unauthorized, 403 forbidden, 404 not_found (including hidden resources), 405 method_not_allowed, 409 conflict, 429 rate_limited, 500 internal and 503 unavailable. Infrastructure errors outside the function may have a different body.
