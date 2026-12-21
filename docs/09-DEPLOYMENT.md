# 09 · Deployment plan

Proposed release procedure for future milestones. No infrastructure, deployment commands or environments are configured by this document. Hosting, regions, retention, recovery targets and provider choices remain [open](07-BUSINESS-RULES.md).

## Prepare

1. Separate local, staging and production data, credentials, Auth redirects, Storage and scheduled jobs. Use synthetic staging data and sandbox messaging destinations.
2. Once a project exists, pin the runtime and pnpm version, install from the frozen lockfile, run strict type checks and Vitest, and build the web assets with Vite. Record the revision and artifact identifiers.
3. Supply only public Supabase connection settings to the browser. Treat all Vite client variables as public. Keep service-role and provider credentials in backend secret management. Scan build output and logs for leaks.
4. Rehearse versioned migrations on a fresh database and an upgrade fixture. Review policies, grants, function privileges and Storage access. Verify backup coverage and rehearse recovery for database and objects separately.

## Stage and release

- Apply backward-compatible schema changes and access policies together. Deploy compatible Edge Functions before dependent web clients. Keep existing API consumers working through the rollout.
- Validate both portals, Auth redirects, clinic isolation, trial expiry, audit capture and clinical history in staging using the [test matrix](08-TESTING-STRATEGY.md). Verify callbacks and scheduled work against sandbox recipients.
- Promote reviewed artifacts and migrations with environment-specific public settings. Verify health and authorized reads with controlled accounts. Enable scheduled processing only after confirming the correct target and no duplicate scheduler.
- Monitor access denials, server errors, payment review failures, queue delays and delivery outcomes. Correlate by request ID without exposing patient or owner content.

## Recovery

Pause affected dispatchers if delivery is unsafe. Revert compatible web and function releases while preserving authorization checks. Prefer corrective migrations for persisted data. Assess writes since backup before any restore. Preserve audit and clinical history, reconcile uncertain sends and payment reviews, then rerun isolation and workflow checks before resuming. Record the incident and remaining risks.
