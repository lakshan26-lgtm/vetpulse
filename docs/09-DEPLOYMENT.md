# 09 · Deployment plan

M18 release preparation · **NO-GO**. The files define a proposed deployment process. No hosted resources have been created, verified or approved. Resolve the [M17 blockers](16-RELEASE-READINESS.md) and [launch checklist](18-PRODUCTION-LAUNCH-CHECKLIST.md) first.

## Isolation and build configuration

| Tier | Supabase and Auth | Frontend | Data |
| --- | --- | --- | --- |
| Development | Local CLI or dedicated development project. Use localhost:5173 callbacks only here | pnpm dev, root .env.development.local from .env.example | Disposable synthetic records |
| Staging | Independent project with its own keys, Auth issuer, sandbox SMTP, exact staging URL and private buckets | Separate protected Vercel project, pnpm build:staging, staging-only previews | Synthetic UAT records, never copied production records |
| Production | New empty project in approved region with unique credentials, approved SMTP and exact HTTPS callbacks | Separate protected Vercel project, pnpm build | No demo users or seeds. First account via controlled invitation only |

Local loopback can stand in for development during tests. Delivery requires three distinct hosted project references. Never assume an existing URL belongs to staging. Keep development, staging and production provider accounts, passwords, signing keys, Vault entries, object stores, backup destinations and project IDs separate. Use project-scoped identities and rotate credentials on any overlap. Keep .env files local and ignored. Only VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY belong in the public build. The corresponding staging and production examples are blank by design. Use no shared .env.local. The offline build without a pair is UI-only. It cannot pass the delivery preflight.

## Supabase procedure for each approved project

1. Record owner, project ref, plan, region, jurisdiction, approved maintenance window and backup evidence. Require MFA on infrastructure accounts. Verify project identity independently against the change ticket. Inventory existing users and rows before the first production migration. Stop if any sample or development data exists. Never use local/seed.sql, reset, test scripts or a copied development database on a hosted project.
2. Run the original SQL suite, upgrade rehearsal, concurrency tests and recovery drill on disposable infrastructure. Use a clean checkout of the reviewed SHA. In a dedicated administrative workspace authenticate the pinned CLI and run `pnpm supabase link --project-ref "$EXPECTED_REF"`, `pnpm supabase migration list --linked` and `pnpm supabase db push --linked --dry-run`. Compare ordered migration versions, extension support, pending locks and schema drift. **Stop before production writes.** A separate, recorded approval must name project, backup, migration head and rollback owner. Only then may the authorized DBA run `pnpm supabase db push --linked` without seeds and recheck the migration list. The frontend workflow has no database deployment credentials.
3. Review RLS, grants and function search paths, then execute the read-only [health queries](../supabase/ops/health.sql). Require zero unprotected tables, invalid indexes and missing/public buckets. Validate both tenants through real PostgREST, Storage and Realtime. Check plans with EXPLAIN on staging. Confirm owner grant, pending-request, release and payment indexes and both appointment exclusion constraints. Supabase Storage must have seven private buckets per project, payment-evidence, hospital-logos, directory-photos, patient-documents, clinical-files, vaccination-documents and inbox-files. Preserve migration MIME/size limits. Test that unlinked uploads and foreign downloads fail.
4. Disable signup and anonymous sign-in. Set Auth Site URL to the tier origin and allow only approved exact callbacks including /accept-invitation and /reset-password. Do not wildcard preview domains. Enable email verification, recovery, rate limits and TOTP enrollment/verification. Install invite.html, recovery.html and staff.html from supabase/templates in the invite, recovery and existing-user magic-link slots respectively. Test expired links, password updates, revoked sessions and the invitation recipient. Use separate approved transactional Auth SMTP. Auth email does not authorize reminder or inbox delivery.
5. Configure runtime secrets through the project secret manager. Deploy each reviewed function using `pnpm supabase functions deploy NAME --project-ref "$EXPECTED_REF"` with NAME set to staff, review-payment, api or notifications. Keep gateway JWT checks on for staff and review-payment. The api handler authenticates through Auth itself. The notifications handler uses independent worker and webhook verification. Verify the function-specific config after deployment. Check auth compatibility with project signing keys on staging. Set gateway quotas on invalid traffic and Auth, staff, review and webhook routes. The owner database limit of 60 validated requests per minute per account is not an upstream abuse control.
6. Verify cron, pg_net and Vault. Inspect the five-minute worker and daily 03:23 retention jobs in the database timezone. Approve the retention window before applying the cron migration. Keep dispatch credentials and worker URL absent in production. Mock delivery can mark a job sent, so do not run the mock worker on production queues. See the mock-only notes below for staging.
7. Follow [initial admin provisioning and operations](19-OPERATIONS-RUNBOOK.md). Capture redacted evidence. Keep secrets out of tickets, CI logs, artifacts and command arguments where possible.

## Proposed Vercel hosting and protected delivery

Vercel is proposed only. After provider approval create two empty projects with framework Other, separate identities and explicit team access. Disable automatic Git deployments, production aliases from previews and automatic promotions. Protect staging and preview URLs. Configure protected production access during verification and restrict production deployment rights to release operators. Use an approved existing domain, validate DNS ownership, TLS certificate chain, HTTP to HTTPS redirect and HSTS. Do not purchase a domain or plan. See [deployment protection](https://vercel.com/docs/deployment-protection) and [project configuration](https://vercel.com/docs/project-configuration).

The workflow builds at the repository root with Node 24 and frozen pnpm 11.25.0. Only apps/web/dist is uploaded. scripts/prepare-site.mjs checks project separation, expected public bundle values and disabled Auth signup before writing vercel.json into that directory. Host as static files with no host-side compilation. SPA deep links rewrite to index.html, fingerprinted assets cache for one year and HTML uses no-store. CSP restricts scripts to self, connections to the selected HTTPS and WSS origins, and denies framing and plugins. Inline styles support the component library. Verify print windows, private image previews and realtime under the deployed policy. Check for server overrides and make sure missing assets return errors.

### GitHub configuration

- Require the **mandatory** status from Validate on main. Protect workflow files and release/launch-decision.txt with independent review. Restrict both GitHub environments to protected main. Production requires independent reviewers, no self-review and no administrator bypass. Confirm the repository plan supports [environment protection](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments). If unavailable or the API cannot verify rules, keep delivery blocked.
- Repository variables DEV_REF, STAGING_REF, PRODUCTION_REF are distinct Supabase refs. STAGING_PROJECT and PRODUCTION_PROJECT are distinct Vercel project IDs. Each environment supplies SITE_URL, VERCEL_ORG_ID, VERCEL_PROJECT_ID, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY and AUTHORIZED_SHA. Use scoped VERCEL_TOKEN and optional PROTECTION_BYPASS secrets per environment. Never pass Vercel credentials into a frontend build. Issue any bypass only to the verified site and rotate after use.
- Controlled frontend delivery is manual. Select main, target, operation and exact SHA. Preview deploys only to staging's preview tier. Review its generated URL separately. Deploy runs the validation workflow and updates the selected project's primary domain. The CLI production flag on staging denotes its own isolated project domain. Verify probes the configured site without redeployment. Smoke failure halts the run and requires investigation or approved rollback. See [recovery](20-DISASTER-RECOVERY.md).
- Production additionally requires recorded STAGING_VERIFIED_SHA and UAT_ACCEPTED_SHA equal to the exact commit, a reviewed GO decision file, explicit deployment authorization and independent environment review. The decision file currently blocks production. Revalidate the exact SHA after changing it. Clear temporary authorizations after use. No automated step publishes a GitHub release or migrates production.

For verify and rollback, set EXPECTED_SITE_SHA to the known deployed or rollback revision. ROLLBACK_ID identifies an approved prior Vercel deployment in the same project. AUTHORIZED_SHA identifies the reviewed workflow commit. A mismatch stops verification. For preview, check the protected deployment URL manually without changing the staging alias.

## Infrastructure estimate

Planning estimate in USD per month, excluding tax and consumption. No plan or vendor is approved.

| Item | Assumption | Estimate |
| --- | --- | ---: |
| [Supabase Pro](https://supabase.com/pricing) | One organization with three independent small projects, $25 base including the first project and two additional projects starting at $10 each | $45+ |
| [Vercel Pro](https://vercel.com/pricing) | One paid seat, two projects and standard usage. Excludes temporary promotions | $20+ |
| Combined baseline | Before optional services and overages | $65+ |

Separate Supabase organizations may be required for isolation or billing. Three independent Pro subscriptions would start around $75 before frontend hosting. Confirm region, compute, usage, project isolation, seats, private-repository review eligibility, SMTP, object backup capacity, PITR, egress, monitoring, domain and deployment protection charges before approval. An estimate excludes any purchase commitment.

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

## M13 mock notification worker

Apply the notification migrations and deploy the notifications Edge Function in an approved environment. Enable Supabase Cron, pg_net and Vault. The function disables gateway JWT verification because the worker uses a dedicated bearer secret and the webhook uses signed requests. Keep both secrets server-side and rotate independently.

- Set NOTIFICATION_PROVIDER to mock. The function refuses unsupported provider modes. NOTIFICATION_MOCK_RESULT can be accepted, delivered, transient_error or permanent_error. Leave it unset to test acceptance.
- Set NOTIFICATION_WORKER_SECRET in the function environment. Store the matching value in Vault under notification_worker_secret, and set notification_worker_url to the HTTPS function URL ending in /functions/v1/notifications. Cron runs every five minutes and stays idle without these Vault entries.
- Set NOTIFICATION_WEBHOOK_SECRET only when testing signed callbacks. Use a separate value from the worker's bearer secret. Confirm callbacks through the /webhook suffix.
- For local testing with Edge Runtime running, serve the function with private environment variables and call its localhost URL with the configured worker bearer. The Cron URL check permits HTTPS only. Queue a synthetic notification in the hospital centre and inspect SENT, DELIVERED or FAILED according to the mock setting.
- Configure a language-specific template and rule, record a consenting owner's channel opt-in, and verify the local time and quiet hours before enabling reminder rules for that hospital. Use synthetic data for smoke tests.
