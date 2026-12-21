# 03 · Logical database design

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
