# ADR 0001 · Share one Supabase backend across phases

**Status** — Required by [project instructions](../../AGENTS.md).

## Context

Hospital staff and platform administrators use web interfaces in Phase 1. Pet owners will use a mobile application in Phase 2. Client-specific authorization could produce inconsistent access to the same pet.

## Decision

Use the same Supabase backend for both phases. Enforce tenant boundaries with clinic_id and RLS. Enforce subscription restrictions and verified pet links on the backend. Keep client presentation separate from access decisions.

## Consequences

Test access through direct requests as well as web flows. Review backend changes for future mobile compatibility. This decision does not select a mobile framework or authorize mobile UI work.
