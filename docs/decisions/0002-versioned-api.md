# ADR 0002 · Version the shared API

**Status** — Proposed. Requires review before implementation.

## Context

Future mobile clients may update on a different schedule from the web application. Clinical changes and payment reviews need consistent validation and audit behavior.

## Proposal

Use versioned Edge Function operations for client workflows, with PostgreSQL transactions and RLS enforcing data boundaries. Preserve compatible response shapes within each major version. See the [draft API](../04-API-SPECIFICATION.md).

## Alternatives and consequences

Direct Supabase access for simple reads could reduce latency but couples clients to database projections. A versioned interface adds deployment and contract testing work while allowing storage changes behind stable operations. Either approach requires database access controls. Review latency and maintenance costs before adoption.
