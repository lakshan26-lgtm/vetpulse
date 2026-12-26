# VetPulse Phase 1 · User guide

These instructions describe the current web build. Some features require an active trial or subscription. Use only your own authorized login and hospital. Contact the administrator if the wrong hospital appears. Never share recovery links, invitation links or passwords.

## Sign in and recover access

Open **Sign in** at /login. For a new invitation use the emailed link to choose a private password, then sign in. An existing account can review pending invitations after signing in. Verify hospital and role before accepting. When multiple hospitals appear, choose the intended one. Use **Forgot password** for a new recovery message. Sign out before changing operators on a shared device.

## Super Admin

1. At /platform/dashboard compare hospital counts, trial status and payment summaries. Use **Hospitals** to search, filter and open details. Check the reporting period and currency before comparing amounts.
2. Under **Subscription plans** create separate monthly and yearly options with names, prices, currencies and transfer instructions. Enable only reviewed plans. Existing payment snapshots retain their original terms.
3. Under **Subscriptions** review start and end dates. To extend a trial select a later date and time and verify the new expiry. Shortening and a dedicated suspension flow are unavailable.
4. Under **Payments** find a submission by hospital, plan or ID. Inspect private evidence on a trusted device and reconcile with the actual transfer and earlier submissions. Approve only when matched. Otherwise reject with an actionable reason. The submitter cannot approve their own payment.
5. Review **Reports** and **Notifications** for platform aggregates. Users, audit logs and settings contain unfinished areas. A platform grant by itself does not provide clinical access.

## Hospital onboarding

Sign in as Super Admin and verify your authenticator. Open Hospitals and select Invite administrator. Send the invitation to a dedicated hospital administrator. After they accept the email, set a password and sign in, confirm their identity. They may see access denied until assignment. Select Add hospital, enter the hospital name, the same email and a trial length of 1 to 3650 days. Select Review hospital, verify the details and select Create hospital. The trial starts immediately. The administrator should sign in again and use Staff Management to invite colleagues. If delivery is rate limited, wait before retrying.

Check the returned clinic ID, first membership and audit event before retrying a failed response. Confirm the first admin sees only the correct hospital after signing in again. Configure hours, time zone and staff before accepting appointments. This assisted workflow still requires staging verification.

## Hospital Admin

- Open **Dashboard** for activity. In **Appointments** configure the hospital timezone, open hours, appointment durations, vet shifts, breaks and leave. The general Settings area is limited.
- Open **Staff Management**, invite a named person and select the least privileged role required. Review pending invitations, resend if appropriate and verify acceptance. Review role and active status before changes. Retain at least one active administrator.
- In **Pet Owners** search before creating a contact. Record approved communication channels and consent. In **Pets** select the existing owner or register both together. Confirm duplicates and the primary link before saving. Archive instead of overwriting history. Directory links alone do not verify an OWNER identity.
- In **Vaccinations** configure catalogue entries. A veterinarian approves schedule rules. Compare due, upcoming and overdue counts with individual records. Use the notification centre for configured reminders. Delivery is mock-only in testing.
- In **Reports** apply date and available category filters. Review the table behind the chart. Export CSV or use print where available. Keep downloads in approved locations and remove local copies according to hospital policy.

## Veterinarian

1. Open **Appointments**, review the assigned patient, check in and start the visit as appropriate. Open the patient history and verify identity before charting.
2. In **Medical Records** record subjective history, objective findings, assessment and plan. Add prescribed items and supporting documents where required. Save a draft and reopen it before finalizing. Finalization preserves a version. Update appointment status separately.
3. As the original author, amend a finalized record by entering the correction and reason. Reopen the latest revision if a stale update is rejected. Never overwrite prior versions.
4. Open **Vaccinations**, confirm approved rules and patient species, and link any scheduled dose explicitly. Record administration and batch details. Explain any due-date override. Review history before issuing a certificate and use **Print or save as PDF**.
5. Only separately approved owner summaries are available through the owner API. The current release uses staff RPCs for summary approval and appointment request review. See the [integration guide](11-MOBILE-API-GUIDE.md).

## Receptionist

- Search **Pet Owners** and **Pets** to confirm patient identity. Registration and contact edits require a Hospital Admin in this build. Escalate missing or incorrect records.
- In **Appointments**, choose **New appointment** or **Walk-in**, patient, linked contact, vet, type and available time. Confirm hospital timezone. If a slot becomes unavailable, refresh and select another. Use **Edit or reschedule** as the keyboard alternative to dragging.
- Confirm or check in a scheduled visit as appropriate. Use cancellation or no-show only when authorized. Walk-ins start checked in. Completed, cancelled and no-show visits are terminal. Reception does not author SOAP records.
- In the clinic inbox, verify the linked recipient and patient before replying. Internal notes are staff-only. Escalate unmatched senders. A queued or mock status does not establish delivery. External channels remain disabled pending approval.

## Subscriptions and payments

At /clinic/subscription select a monthly or yearly plan, verify the amount and currency, follow the transfer instructions and upload one PDF, JPEG or PNG up to 10 MiB. Evidence remains available during read-only expiry. Resume an interrupted payment from history instead of submitting a second transfer. A pending submission does not unlock editing. Check decisions and dates after manual review. If rejected, review the reason before correcting the submission.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Invitation expired or wrong hospital | Stop and request a fresh invitation from the correct administrator. |
| Session expired or access denied | Sign in again and check hospital and role. Do not use someone else's account. |
| Hospital is read-only | Verify trial and subscription dates. Ask the Hospital Admin to check payment status. |
| No appointment slots | Check active patient and contact, timezone, duration, vet hours, leave and conflicting appointments. |
| Record changed during editing | Refresh and reconcile with the latest version. Preserve amendment reasons. |
| Upload interrupted | Check file size and format. Reopen payment history or the intended record before retrying. |
| Unexpected patient, hospital or file visible | Stop, avoid copying data, sign out and report immediately through the approved security channel. |

For support provide the time, screen, action and a request ID where available. Exclude passwords, patient information, access tokens and payment documents.
