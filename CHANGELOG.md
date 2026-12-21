# VetPulse changelog

## Unreleased

### Added

- M03 Supabase login, email recovery, invitation acceptance, hospital selection, session and access screens, protected role destinations, membership-based navigation and entitlement warnings. Added session-aware RLS, a trusted access RPC, invitation profile provisioning, generated types and access tests.

- M02 local database foundation with nine RLS-protected tables, atomic hospital onboarding, tenant-bound billing, private payment evidence, audit triggers, local fixtures, SQL security tests and generated TypeScript types.

- Supabase foundation with a pinned CLI, local configuration, typed lazy client, public configuration validation, environment templates, database type generation and client tests.

- M01 design system with the supplied VetPulse wordmark traced as SVG, light and dark tokens, Inter and Nunito Sans, shared controls, feedback, responsive layout previews, development-only showcase and axe browser checks.

- M00 application initialization with a pnpm workspace, React welcome page, shared UI and validation, strict TypeScript, linting, formatting, Vitest, Playwright and GitHub Actions. The optional greeting is held in memory only.

- Repository guidance in [AGENTS.md](AGENTS.md) covering project scope, stack, security and milestone approval.
- Phase 1 [product requirements](docs/01-PRODUCT-REQUIREMENTS.md), [architecture](docs/02-SYSTEM-ARCHITECTURE.md), [database design](docs/03-DATABASE-DESIGN.md) and [API specification](docs/04-API-SPECIFICATION.md).
- [Security and roles](docs/05-SECURITY-RBAC.md), [design system](docs/06-DESIGN-SYSTEM.md) and [business rules with unresolved decisions](docs/07-BUSINESS-RULES.md).
- [Testing strategy](docs/08-TESTING-STRATEGY.md), [deployment plan](docs/09-DEPLOYMENT.md), [roadmap](docs/10-DEVELOPMENT-ROADMAP.md) and [milestone tracker](TASKS.md).
- Architecture records for the [required shared backend](docs/decisions/0001-shared-backend.md) and [proposed versioned API](docs/decisions/0002-versioned-api.md).

The earlier M0 baseline contains documentation only. No application features or database resources were released.
