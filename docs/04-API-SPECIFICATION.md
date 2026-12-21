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
