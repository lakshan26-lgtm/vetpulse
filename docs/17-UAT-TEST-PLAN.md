# M18 · Phase 1 user acceptance plan

**NOT RUN. No stakeholder sign-off.** The automated QA ledger is separate from acceptance. Do not use production identities, real clinical data, genuine transfers or external notification destinations.

## Session and evidence

The coordinator records one copy per test cycle. Capture release SHA, staging deployment ID, migration head, date and timezone, browser/device, tester name and role, hospital alias, expected and actual outcome, redacted evidence link, defect ID and retest. Unassigned means no named tester has executed the scenario. Replace each dash with observed results or an explicit reason. Never paste passwords, links with tokens, patient names or payment documents into the register.

Prepare two synthetic hospitals A and B with distinct staff and pets. A has a short custom trial, B an expired trial. Prepare monthly and annual options, sample transfer evidence, mock-only delivery, open and blocked appointment slots, one owner verified for multiple patients and another with no grant to A. Use resettable fixtures and trusted test inboxes. Capture starting counts and timestamps. Run denial cases from separate profiles, then confirm no changes as an authorized reviewer.

| ID / role | Steps | Expected outcome | Tester / date | Actual | Defect | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| S1 SUPER_ADMIN | Invite first administrator, onboard A with a 10-day trial and inspect the grant | Only chosen profile gains A admin access. Clinic and actor audited. Current UI lacks the complete journey | Unassigned | No end-to-end onboarding UI | M17 onboarding | BLOCKED |
| S2 | Extend A, try shortening, move test clock across expiry | Extension recorded, shortening rejected, reads retained and tenant writes denied after expiry | Unassigned | — | — | NOT RUN |
| S3 | Create monthly and yearly options, change price after intake | Both intervals selectable. Historical payment retains quoted terms | Unassigned | — | — | NOT RUN |
| S4 | Inspect evidence, reject mismatch, approve corrected submission twice | Reason visible, only one effective activation and audit decision | Unassigned | — | — | NOT RUN |
| S5 | Compare metrics with fixture ledger and open hospital detail | Counts and effective recurring totals reconcile. Clinical notes absent | Unassigned | — | — | NOT RUN |
| H1 CLINIC_ADMIN | Configure timezone, business hours, shifts, breaks and leave | Local calendar respects every exclusion. B unaffected | Unassigned | — | — | NOT RUN |
| H2 | Invite and activate a vet, change role, deactivate, try removing last admin | Invitation bound to intended recipient. Access changes and last-admin protection hold | Unassigned | — | — | NOT RUN |
| H3 | Create owner and pet, add secondary link, inspect duplicate prompt, archive and restore | Primary link preserved, archive affects active lists, no automatic OWNER grant | Unassigned | — | — | NOT RUN |
| H4 | Book and reschedule across vets, attempt overlap | Valid slot persists. Second overlapping booking rejected | Unassigned | — | — | NOT RUN |
| H5 | Configure vaccine catalogue, obtain vet approval and compare due totals | Unapproved interval not used. Due and overdue totals match fixtures | Unassigned | — | — | NOT RUN |
| H6 | Filter patient report, export, compare B totals | Only A rows and corresponding chart counts appear | Unassigned | — | — | NOT RUN |
| H7 | From expired B submit evidence, interrupt upload, retry, approve yearly renewal | No tenant editing before verification. Same keyed retry reuses payment. Verified term restores permitted writes | Unassigned | — | — | NOT RUN |
| V1 VET | Review assigned calendar, check in and start visit | Correct patient and allowed status transitions only | Unassigned | — | — | NOT RUN |
| V2 | Open patient history and try foreign patient URL | Authorized history available. B clinical detail concealed | Unassigned | — | — | NOT RUN |
| V3 | Save SOAP draft, reopen and finalize | Fields persist and final version cannot be overwritten | Unassigned | — | — | NOT RUN |
| V4 | Add prescription to consultation and compare final version | Authored values and attribution retained | Unassigned | — | — | NOT RUN |
| V5 | Record linked vaccination, override due date with reason and issue certificate | Linked schedule completes. Certificate reflects recorded revision | Unassigned | — | — | NOT RUN |
| V6 | Amend finalized record, retry stale revision and ask second vet to edit | Original preserved, amendment attributed, stale and unauthorized writes denied | Unassigned | — | — | NOT RUN |
| R1 RECEPTIONIST | Find new patient, attempt creation, escalate to admin | Read-only directory prevents creation. Admin registers patient | Unassigned | — | — | NOT RUN |
| R2 | Search owner and attempt contact registration | No unauthorized save. Admin completes authorized registration | Unassigned | — | — | NOT RUN |
| R3 | Book registered patient and attempt unavailable slot | Only active owner/patient and available vet accepted | Unassigned | — | — | NOT RUN |
| R4 | Confirm, check in and attempt invalid transition | Allowed status saved with history. Invalid transition rejected | Unassigned | — | — | NOT RUN |
| R5 | Send mock reply, add internal note, attempt unmatched sender | Verified thread receives permitted reply only. Internal note stays private | Unassigned | — | — | NOT RUN |
| O1 OWNER API | Invite, confirm, activate, recover password and sign out | Verified session required, revoked token denied. No self-registration | Unassigned | — | — | NOT RUN |
| O2 | Read linked pets across clinics, try unrelated ID, revoke link | Only verified scope appears. Revocation removes access on next request | Unassigned | — | — | NOT RUN |
| O3 | Read vaccinations before and after vet release and amendment | Current approved summary only. No internal details | Unassigned | — | — | NOT RUN |
| O4 | Submit request twice with one key, then have staff approve | One pending request, no reservation before approval, availability rechecked | Unassigned | — | — | NOT RUN |
| O5 | Post to linked in-app thread and query another owner’s thread | Only participant messages available. Staff-only activity excluded | Unassigned | — | — | NOT RUN |
| O6 | Change preferences, replay stale update, register, refresh and remove test device | Version conflict handled, no token returned, no push delivered | Unassigned | — | — | NOT RUN |

## Sign-off

A blocked or unexecuted case cannot pass. Confirm the receptionist registration expectation with the practice lead before accepting R1–R2. The current role matrix reserves directory edits for CLINIC_ADMIN. Record product changes as separate approved work. For every failure record impact, assigned owner, correction revision, independent retest and evidence.

| Decision | Named reviewer | Date / evidence | Status |
| --- | --- | --- | --- |
| Platform and billing | Unassigned | — | Pending |
| Hospital operations and reception | Unassigned | — | Pending |
| Clinical safety and owner disclosure | Unassigned | — | Pending |
| Security, reliability and accessibility | Unassigned | — | Pending |
| Final product owner approval for exact SHA | Unassigned | — | Pending |

Only after all mandatory cases pass and named stakeholders approve may a release manager record UAT_ACCEPTED_SHA. A new candidate requires renewed evidence.
