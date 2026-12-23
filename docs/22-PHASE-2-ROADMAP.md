# Phase 2 proposal · Pet owner access

**Planning only. Phase 2 has not started.** No mobile framework has been selected. Each milestone needs independent approval. Continue using the same Supabase project as the web application within each environment and the existing [owner API](11-MOBILE-API-GUIDE.md). No alternate identity store or client-only permission checks.

| Proposed sequence | Deliverable | Evidence to exit |
| --- | --- | --- |
| P2.0 readiness | Resolve M17 and M18 blockers, verify live owner contracts, define support, accessibility, privacy and release requirements | Signed Phase 1 decision, staging results, threat review and approved product scope |
| P2.1 identity | Design invitation activation, verified links, recovery, secure device session storage and account switching | Prove no contact-based grants, revocation across all sessions, token refresh and safe sign-out |
| P2.2 patient access | Hospital switcher, multi-pet directory and approved clinical summaries | Cross-owner and cross-hospital denial, amendment withdrawal, accessible navigation and cache eviction |
| P2.3 booking | Request appointments through existing availability checks and staff approval | No reservation before approval, retries preserve one request, conflicts and timezones handled |
| P2.4 messaging | Verified participant inbox, notification history and preferences | No private notes or unauthorized attachments, opt-out and consent tests, accessibility approval |
| P2.5 delivery | Evaluate provider, registration lifecycle, token rotation and generic notification text | Independent provider, budget and privacy approval plus sandbox testing before any live dispatch |
| P2.6 reliability | Evaluate offline requirements, cursor reconciliation, conflict policies and secure storage | Recovery from revoked links and stale caches, no unintended offline writes, measured field performance |
| P2.7 pilot | Physical-device accessibility, security and controlled distribution | Stakeholder sign-off, support coverage, rollback drill and separate release approval |

Decisions still required include supported platforms, account and pet transfer evidence, shared ownership, scope of approved attachments, local retention and deletion rules, device loss, quiet hours and platform-specific store requirements. Public registration remains disabled. Do not assume that a verified link permits all actions.
