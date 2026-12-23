# M17 defensive security review

Scope covers local source, browser assets, dependencies and disposable synthetic fixtures. Review categories follow the [OWASP Top 10](https://top10.owasp.org/2025/) and [API Security Top 10](https://owasp.org/API-Security/editions/2023/en/0x11-t10/). No production probes, credential testing, live provider calls or external penetration testing were performed.

## Authorization and data integrity

| Identity | Confirmed locally | Remaining evidence |
| --- | --- | --- |
| SUPER_ADMIN | Custom trial onboarding and first membership, payment decisions, platform aggregates, disabled and revoked grant denial | Real platform login, UI onboarding and concurrent reviews |
| CLINIC_ADMIN | Staff management, pending evidence during expiry, last-admin protection, link grants, no self-extension of trial | Real invite delivery and object lifecycle |
| VET | Clinical authorship, revision history and vet-restricted operations | Two simultaneous editors and live attachment downloads |
| RECEPTIONIST | Appointment access, no clinical workspace, no hospital administration | Live role-change propagation |
| OWNER | Confirmed invited identity, separate per-link approval, unrelated pet/thread denial, revocation, stale session and trial write denial | Deployed Auth, gateway and multi-device sessions |

The security suite checks row security on all public and private application tables in its fixture, private grant denial, mixed-clinic foreign keys, direct role changes, protected audits, appointment conflicts, evidence ownership and file metadata policies. Authenticated and anonymous database roles are used for denial tests. Publication membership is checked. There was no observed tenant escape in executed tests. Publication membership alone does not verify socket delivery. Treat any observed cross-tenant row, file, event or export as a critical release blocker.

## Findings and decisions

- **Resolved, defense in depth.** Private trial history and staff invites were grant-restricted but lacked RLS. Migration 00200 adds default-deny row security. The QA suite checks every application relation. Directory and booking policies in 00300 use the caller's live membership under existing RLS. They preserve assigned-vet restrictions.
- **Resolved for keyed retries.** A failed evidence upload could create another pending payment when retried. Migration 00400 binds the request UUID to clinic, actor, option and quoted version. The upload component retains its key for the mounted quote. Reusing that key returns the original payment. New forms or legacy callers without a key can still create distinct pending submissions. Duplicate approval is rejected after a decision. True simultaneous approval remains unverified.
- **Input and output controls.** The owner handler verifies Auth before dispatch, checks strict request and response schemas, limits JSON body size and hides backend errors. SQL projections exclude internal clinical notes. React text rendering and CSV formula neutralization were reviewed. No comprehensive injection, XSS or CSRF certification is claimed. Bearer-authenticated calls need explicit tokens. Reassess origin and CSRF controls before introducing cookie-based authentication.
- **Files and integrations.** Private paths and upload metadata were exercised in SQL. Live bucket enforcement, actual malicious-file screening, signed-link expiry and tenant-specific socket delivery remain BLOCKED. Owner downloads remain disabled. Notification signatures check timestamp and HMAC. Mock processing and replay checks do not validate real provider credentials or webhook configuration.
- **Resource limits and availability.** The owner API limits validated calls per account. Gateway abuse controls, invalid-token volume, staff endpoint throttling, request timeouts and sustained queue backlogs remain unverified. Patient lists still download all pages in batches. The UI's local pagination is not a server-side search boundary.
- **Supply chain, secrets and configuration.** pnpm audit --audit-level high returned no known vulnerabilities during this run. scripts/check-public-assets.mjs checks tracked and pending files and emitted assets for selected privileged key signatures and server-only configuration markers. No matches were reported. This excludes ignored local credentials, historical commits, remote settings and unrecognized provider formats. No service key was needed for tests.
- **Monitoring and recovery.** Transaction audit and negative access assertions passed. Operational log redaction, alert delivery, full backup restoration, retention and disaster recovery targets are NOT RUN. See [release gates](16-RELEASE-READINESS.md).

The final signature scan examined 195 repository files and 32 built assets. No critical or high-severity issue was confirmed by the executed checks. Mandatory integration gaps prevent a release clearance.
