# VetPulse contributor instructions

VetPulse is a multi-tenant veterinary hospital management SaaS platform. These instructions apply throughout the repository.

## Scope

- Work on one approved milestone at a time. Do not begin the next milestone without approval.
- Phase 1 covers the hospital web application and the Super Admin portal.
- Phase 2 covers the pet owner mobile application. Do not implement the mobile UI during Phase 1.
- Both phases must use the same Supabase backend. Keep authorization and business rules independent of the web client.

## Architecture and stack

- Use pnpm for package management and Vite for the React web application. Enable strict TypeScript.
- Organize code into modular features with clear boundaries so the application can scale. Share reusable UI components across features.
- Use Tailwind CSS, shadcn/ui and Lucide React for the interface.
- Use TanStack Query for server state, React Hook Form for forms and Zod for validation.
- Use Supabase PostgreSQL, Auth, Storage, Edge Functions and Cron.
- Manage schema, database function and security policy changes through version-controlled migrations. Test migrations before deployment.

## Branding and accessibility

Use a modern, professional, warm and pet-friendly design. Define the palette in centralized design tokens and use those tokens in components.

| Token | Color |
| --- | --- |
| Primary | `#11768F` |
| Secondary | `#F64460` |
| Background | `#F6F4F0` |

Meet WCAG 2.2 AA. Verify color contrast, keyboard navigation, visible focus and accessible names. Use text or icons alongside color to communicate status.

## Roles and business rules

- Use the role identifiers `SUPER_ADMIN`, `CLINIC_ADMIN`, `VET`, `RECEPTIONIST` and `OWNER`.
- Each hospital is a tenant. The `SUPER_ADMIN` manages hospital tenants and assigns the first `CLINIC_ADMIN` for each hospital.
- Support a custom trial duration per hospital. When a trial expires without an active subscription, the hospital becomes read-only.
- Support monthly and yearly subscriptions. Require manual payment verification.
- Enforce subscription restrictions on the backend across all write paths, including direct database requests and Edge Functions.

## Security and clinical records

- Scope tenant data by `clinic_id`. Enforce isolation with Supabase Row Level Security (RLS) on tenant tables and Storage objects.
- Check authenticated identity, membership and permissions on the backend. Never trust client-supplied roles or clinic IDs. Prevent cross-tenant access and privilege escalation.
- Restrict each `OWNER` to pets with a verified link to that owner.
- Never commit secrets. Keep Supabase service-role keys exclusively in trusted backend environments. Never expose them in client bundles, responses or logs.
- Maintain audit logs for sensitive actions. Record the actor, action, affected record, timestamp and applicable clinic.
- Preserve original clinical records and the full history of amendments, including who made each change and when.

## Milestone completion

- Write and run automated tests for changed behavior. Use Vitest for unit and integration tests and Playwright for end-to-end workflows.
- For relevant changes, test denied access as well as successful operations. Cover cross-tenant requests, privilege escalation, unverified pet links and writes after trial expiry.
- Update documentation after each milestone. Record what changed, how to verify it and any remaining limitations.
