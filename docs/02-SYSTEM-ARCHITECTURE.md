# 02 · System architecture

## Required boundaries

The hospital web application and Super Admin portal share Supabase with the future mobile client. Keep business decisions and access checks on the backend. Separate portal navigation provides no security boundary. See [ADR 0001](decisions/0001-shared-backend.md).

## Proposed component responsibilities

| Component | Responsibility |
| --- | --- |
| Web | React, strict TypeScript, Vite and pnpm. Organize by hospital administration, billing, directory, scheduling, clinical history and communications. Share accessible Tailwind CSS and shadcn/ui components with Lucide React icons. |
| Client data | TanStack Query manages server state. Include actor and clinic in cache keys and clear sensitive caches on logout or scope changes. React Hook Form and Zod provide form feedback. |
| Supabase Auth | Establish user identity. Resolve current permissions and verified links from trusted backend data. |
| Edge Functions | Expose [versioned operations](04-API-SPECIFICATION.md), validate input independently, coordinate external calls and pass user context to PostgreSQL. |
| PostgreSQL | Own relational integrity, RLS, subscription checks, transactions, clinical versions and audits. Restrict direct access to tables behind protected operations. |
| Storage | Apply tenant and resource policies to private objects if file workflows are approved. |
| Cron | Invoke reminder processing. A schedule alone confers no permission to send. |

## Proposed request flows

1. **Onboarding.** Authenticate the platform administrator. Persist the hospital and trial configuration with an audit event. Track first administrator assignment separately from successful sign-in. A failed identity invitation must be distinguishable from completed onboarding so a retry can reuse the hospital.
2. **Clinical write.** Resolve actor, hospital and pet. In one transaction check the current entitlement and permissions, lock the relevant version, append the entry or amendment and write the audit event. Return the new version only after commit. Refresh the scoped history.
3. **Reminder.** Derive work from approved events. Claim a due item once, recheck source validity, recipient eligibility and clinic access before dispatch, then record the provider outcome. Reconcile ambiguous outcomes before retrying. Avoid external calls inside database transactions.
4. **Conversation.** Authenticate a sender or verify the inbound provider request. Resolve the sender independently of the provider signature, check participation and pet access, deduplicate the event and append to the correct thread. Apply the same checks when reading replies.

Channel selection and rules for expired clinics remain [open](07-BUSINESS-RULES.md). Keep transport adapters separate from clinical data and message authorization. No provider or deployment topology is selected.

## Supabase client boundary

The shared client factory in `packages/api-client` accepts a public project origin and publishable key. It uses the database contract in `src/database.types.ts`. Each application creates its own getter and reuses the resulting SDK instance. The web adapter reads only the two public values from Vite. Configuration is optional for the standalone UI and required at first SDK use. No tenant permissions are inferred from a publishable key.

The CLI configuration is local to this repository. See [setup and type generation](../README.md#supabase-foundation). Schema changes, authorization policies, authentication flows and remote deployment are separate milestones.

## M03 session boundary

The web auth provider subscribes to the Supabase SDK and uses TanStack Query to fetch `my_access()` for the current identity. The selected clinic is a per-tab preference bound to the user ID and checked against active memberships. Changing hospitals drops non-access query data. Signing out clears cached data and selection. A failure to verify access blocks protected pages.

Email credentials are captured before router startup, removed from the address bar and held in memory. A separate nonpersistent SDK client verifies the one-time hash or establishes the Supabase callback session. It updates the password without reusing the main browser session. The recovery path requests global sign-out, and the invitation path closes the temporary session. The primary client disables automatic URL session detection.

## M16 shared owner access

The four web roles retain their Supabase sessions and existing RLS, RPC and Edge workflows. The future OWNER client uses the same Auth identities, directory, scheduler, records, notification queue and inbox. The api Edge Function authenticates and validates against packages/validation. PostgreSQL authorizes and projects approved fields. Both Edge and packages/api-client validate responses. packages/types derives public contracts independently of generated database rows. No separate database, mobile UI, offline engine or push provider is involved. See the [integration guide](11-MOBILE-API-GUIDE.md).
