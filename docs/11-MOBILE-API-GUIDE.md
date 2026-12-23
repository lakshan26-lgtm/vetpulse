# M16 owner integration

## Routing

Use one Supabase project per environment across all clients. The function name is `api`. The Supabase gateway adds `/functions/v1` before the logical path. Both version numbers are intentional. No hosted deployment has been performed.

| Environment | URL for profile |
| --- | --- |
| Hosted after deployment | `https://<project-ref>.supabase.co/functions/v1/api/v1/owner/profile` |
| Supabase local | `http://127.0.0.1:54321/functions/v1/api/v1/owner/profile` |

Use the project publishable key in `apikey` and the current access token in `Authorization: Bearer <access-token>`. The gateway JWT switch is disabled for this function because the handler calls Auth with the token and checks the returned user before accessing the database. Keep that check mandatory. The service credential lives only in the function runtime. OPTIONS preflight is public.

## Provisioning and recovery

1. Keep public signup disabled in Auth on every environment. A trusted operator sends an Auth admin invitation to a verified destination. Configure only trusted redirect origins and use the project's invitation and recovery templates with token hashes. Never place the admin credential in a client.
2. Pass the invite or recovery hash to `finishOwnerLink` with a separate nonpersisting Supabase Auth client, the expected flow and the new password. It verifies the one-time token through Auth before changing the password and signs out the temporary session. Discard the link immediately. For recovery, call `ownerAuth(auth).recover(email, allowedRedirect)` and display the same acknowledgement for all addresses.
3. After email confirmation, a SUPER_ADMIN calls `activate_owner(account)` with the Auth UUID. The profile receives OWNER eligibility. No pets are visible yet.
4. A CLINIC_ADMIN checks independent proof of account identity and authority for each patient, then calls `verify_owner_link(tenant, account, link, proof)`. Use the directory link UUID and an opaque evidence reference. Record no evidence documents or contact details in the reference. Pass null proof to revoke. A second hospital performs its own verification. Shared pets require distinct directory links. Never infer grants from email or telephone.
5. Sign in with `ownerAuth(auth).signIn(email, password)`. Supply a platform secure storage adapter to Supabase Auth, allow session refresh, and stop refresh while suspended. Use the current session on each call. On sign-out, deactivate/remove devices first, call `signOut()`, erase local data and cancel pending requests. Revoked sessions fail the database check.

## Client example

```ts
import { ownerAuth, ownerClient, ownerPages } from '@vetpulse/api-client'

const session = ownerAuth(supabase.auth)
const api = ownerClient({ url, publishableKey }, session.token, fetch)
for await (const pets of ownerPages((cursor) =>
  api.call('pets', { cursor, limit: 25, sort: 'asc' }, { signal }),
)) {
  consume(pets)
}
const options = await api.call('bookingOptions', {}, { id: clinicId })
const request = await api.call('requestAppointment', {
  petId, vetId: options.vets[0].id, typeId: options.types[0].id,
  startsAt: '2027-01-20T09:30:00Z', reason: 'Annual checkup',
}, { key: uniqueRequestUuid, signal })
```

Check for empty lists and let the owner select the clinician and type before submitting. The example assumes both lists contain an entry. Pass true as the fourth client argument only for local loopback development. Runtime requirements include Fetch, AbortSignal and URL. No DOM, React or mobile framework is needed. Inject fetch and the session provider in tests.

## Workflow boundaries

- Requests return PENDING and reserve no slot. Staff list them with `pending_owner_requests(tenant)` and use `review_owner_request(tenant, request, approve)`. A receptionist or clinic administrator must approve. The normal booking function rechecks hours, breaks, leave, active linkage and database exclusion constraints. Show confirmed visits from appointments only. No staff UI was added.
- A VET publishes a separately written summary through `release_owner_summary(tenant, category, source, version_no, content)`. Use `medicalRecords` or `vaccinations`. Null content withdraws a release. A changed source revision needs new approval. No attachment is approved in v1. No Storage path or signed URL is returned.
- Only pet-linked IN_APP conversations for the verified contact appear. Open and pending threads accept replies. The notification list contains delivered/sent non-test due reminders only. Push preference is an account opt-in independent of hospital channel consent. No push transport runs.
- Generate a random installation UUID. POST devices with `{"id":"77dc3fdf-2a20-4b5a-b8b6-706e206624d4","platform":"ios","token":"example-token","active":true}`. Save the returned updatedAt. Include that value on each refresh or activation change. DELETE devices/{id} takes a JSON body containing updatedAt. The token is never returned. Rotate the installation UUID after account changes.

## Synchronization and failure handling

Use the exact updatedAt string including fractional seconds for conditional writes. Profile and preferences share a version. On 409 reload the data and resolve the change before using a fresh key. Preserve the same key and identical payload for a retry. The client retries once for a transport failure or 502/503/504. It never retries cancellation, validation, authorization, rate limits or conflicts. Back off until the next minute after 429.

Use inclusive since with an overlap and deduplicate by ID and updatedAt. Follow nextCursor until null using identical filters and order. Keep timestamps in UTC and display in the hospital timeZone. Hide archived pets from active pickers. Reconcile full lists on sign-in, grant changes, resumption and periodically. Revocation, withdrawal, delivery changes and new visibility of old records cannot be inferred from a timestamp alone. Clear cached details on denial. No offline change queue or deletion feed exists.

## Verification and rollout

Run `pnpm test`, `pnpm build`, `pnpm lint`, `pnpm format:check` and `pnpm test:e2e`. Regenerate the OpenAPI 3.1 document with `node scripts/owner-openapi.mjs` on Node 24. The file uses JSON syntax, valid YAML 1.2. Vitest runs PostgreSQL via PGlite with test Auth and Storage relations, excluding the unrelated cron/network migration. HTTP tests use a mock Auth and RPC transport.

Before rollout run all migrations on a fresh local Supabase stack, `pnpm db:test`, regenerate database types and serve `pnpm supabase functions serve api`. Exercise real invitation, recovery, refresh, sign-out, revoked links and device removal through the gateway. Confirm signup is disabled, redirect allowlists, SMTP, request throttling and secret isolation. Apply the reviewed migration before deploying `pnpm supabase functions deploy api` to the intended environment. Verify the deployed URL and rollback plan on staging before production. No deployment or live email is included in these checks.
