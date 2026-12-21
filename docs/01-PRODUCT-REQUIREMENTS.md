# 01 · Phase 1 product requirements

VetPulse gives hospitals a web workspace for patient care and communication. A separate Super Admin portal manages hospital tenants. Both use the same backend that will serve the Phase 2 pet owner mobile application. No mobile UI is in scope.

[AGENTS.md](../AGENTS.md) and the supplied project requirements govern this baseline. The criteria below describe intended outcomes. They do not indicate implementation or authorize a milestone. See [business rules](07-BUSINESS-RULES.md) for assumptions and unresolved decisions.

## User journeys and acceptance criteria

| ID | Journey | Observable outcome |
| --- | --- | --- |
| P1 | Onboard a hospital | A SUPER_ADMIN creates a distinct tenant, configures its trial duration and assigns its first CLINIC_ADMIN. A different hospital cannot see its data. |
| P2 | Manage access and billing | Two hospitals can have different trial durations. Monthly and yearly terms are supported. A payment cannot pass verification without human review. An expired trial without an active subscription allows authorized reads and rejects hospital writes. |
| P3 | Manage owners and pets | Authorized staff can register, find and update owner and pet records and view their relationships. A contact record alone grants no OWNER access. |
| P4 | Manage appointments | Authorized staff can schedule, review and change a pet's appointment. The appointment stays within the selected hospital and refers to the intended pet. |
| P5 | Maintain medical records | Authorized users can review a pet's history, record care and trace amendments to the original entry, author and time. |
| P6 | Track vaccinations | Authorized users can record and retrieve a vaccination against the correct pet. A record does not imply a particular future dosing schedule. |
| P7 | Automate reminders | An approved trigger produces a reminder for the intended recipient without manual dispatch. A failed delivery is distinguishable from success. |
| P8 | Exchange messages | A hospital and an authorized owner can send and receive replies in the same conversation through an approved channel. Unrelated users cannot read the conversation. |
| P9 | Support future mobile access | A client independent of the web UI can exercise the shared API. Owner requests for unverified or unrelated pets fail. |

## Release conditions

Apply [security controls](05-SECURITY-RBAC.md) and [WCAG 2.2 AA design guidance](06-DESIGN-SYSTEM.md) to both web surfaces. Demonstrate the journeys with synthetic data using the [test strategy](08-TESTING-STRATEGY.md). P7 and P8 require channel decisions before end-to-end acceptance. A simulated exchange alone cannot establish live delivery.
