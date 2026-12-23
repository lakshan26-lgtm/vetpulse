# VetPulse v1.0.0 · Proposed release notes

**Draft, unpublished. No release date or production availability.**

## Intended audience

Super Admins and hospital teams using the Phase 1 web application. The pet owner mobile application is outside this release.

## Candidate capabilities

- Separate platform and hospital workspaces, role-based navigation, invited accounts and session-aware access.
- Custom trials, read-only expiry, monthly and yearly plans, private payment evidence and manual verification.
- Staff invitations, patient and owner directories, linked contacts, scheduling, availability and visit status history.
- Veterinary SOAP records, prescriptions, amendments, vaccination scheduling and certificates.
- Hospital inbox, mock reminders, dashboards, aggregate reports and CSV and print workflows.
- A versioned owner API with verified links, controlled clinical summaries, request approval, preferences and device lifecycle. No public owner signup or live push.
- Candidate hardening includes private-table RLS, faster membership checks, payment retry protection, protected initial-admin provisioning, privacy-limited operational events and proposed deployment gates.

## Known limitations

The complete onboarding UI, a dedicated suspension workflow and some platform administration screens are unfinished. Directory registration is restricted to hospital administrators. External notification delivery stays disabled. Real service integration, MFA enforcement, full restore, accessibility review and stakeholder acceptance remain outstanding. Do not advertise this candidate as production-ready.

## Upgrade and support

Read the [deployment plan](09-DEPLOYMENT.md), [checklist](18-PRODUCTION-LAUNCH-CHECKLIST.md) and [recovery plan](20-DISASTER-RECOVERY.md) before any change. Apply only reviewed migrations in order. Never seed hosted production. See the [user guide](21-USER-GUIDE.md) for support and escalation. Record an approved support contact, exact revision, migration head, release date and rollback reference before publication.
