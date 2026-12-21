# 10 · Phase 1 development roadmap

M00 and M01 split the M1 foundation into application initialization and reusable UI. See the milestone tracker for current progress. The sequence below is proposed. Work on one approved milestone at a time. Resolve relevant [open questions](07-BUSINESS-RULES.md) before implementing dependent behavior.

| Milestone | Scope and dependencies | Evidence for completion |
| --- | --- | --- |
| M0 | Requirements and design baseline | Linked specifications, decision records, open questions and progress tracker |
| M1 | Web foundation and shared components after approval of M1 | Strict TypeScript build, accessible shell, centralized tokens and running Vitest and Playwright checks |
| M2 | Identity, isolation and onboarding after M1 and Q1–Q3 | P1, two-clinic RLS tests, first administrator assignment and audit evidence |
| M3 | Trials, subscriptions and manual verification after M2 and Q3–Q4 | P2, expiry boundary tests and backend enforcement across write paths |
| M4 | Owner and pet directory after M3 and Q5 | P3 and P9, verified access, link revocation and shared API tests |
| M5 | Scheduling after M4 and Q6 | P4, appointment lifecycle and conflict tests under approved rules |
| M6 | Clinical history and vaccinations after M5 and Q7 | P5–P6, original and amended versions, audit and access tests |
| M7 | Automated reminders after M6 and Q8 plus applicable Q9 restrictions | P7, sandbox delivery, duplicate prevention and failure evidence |
| M8 | Two-way messaging after M7 and Q9 | P8, verified replies and thread isolation |
| M9 | Release readiness after M8 | P1–P9 regression evidence, WCAG 2.2 AA review, deployment and recovery rehearsal |

Review Q10 before any affected infrastructure or data decision. Apply security, accessibility, mobile contract compatibility and automated tests throughout. Update [progress](../TASKS.md), [change history](../CHANGELOG.md) and affected specifications at each milestone. Phase 2 mobile UI requires separate scope and approval.
