# ADR 0001 — Repository boundaries and technology direction

**Status:** Accepted by owner in F0 review (2026-12-20–21); F0 formally accepted 2026-12-21.

Evidence: [F0 review findings](../review/f0-findings.md), Q1–Q3, Q9–Q10.

## Context

Independent upstream physics packages are pure TypeScript and publish verification evidence.
Specialist applications need shared model, execution and provenance services while retaining
their own domain UX. The first applications are water and thermal designers.

## Decision

1. Maintain the three repository roles in the [foundation specification](../foundation.md);
   do not replicate solvers or verification claims in the framework.
2. Use strict ESM TypeScript, pnpm workspaces and a Node 24 baseline; use pinned released engine
   packages and adapters over the runtime/protocol. Keep optional transports and UI outside core
   contracts. Defer exact dependency versions and package publishing scope until F1.
3. Start browser-friendly, with portable JSON persistence. Defer UI stack, deployment,
   storage backend and AI provider selection to the relevant phase.
4. Proceed through [F0–F5+ gates](../roadmap.md) and keep the first workflow bounded.
5. Require author/owner review for architectural changes and PR evidence for tests.
6. Adopt MIT for the framework; application licensing is independent (see Q10 in the review).
7. Keep core independent of UI, persistence technology and AI; split modules only as justified.
   Require typed interfaces, dependency tests and pinned dependencies with reproducible lockfile.

## Alternatives

- Single monorepo across engines and applications: simpler coordinated builds, but risks coupling
  physics verification and product release schedules.
- Python-first platform: attractive for scientific tooling but direct integration with the current
  TypeScript/browser engine ecosystem would need a transport boundary from day one.
- Full multiphysics workbench first: broad initial surface, higher risk and delayed evidence of
  practical reuse. Prefer two focused applications before generalization.

## Consequences

Three repositories have independent versioning and contract compatibility must be tested.
TypeScript reduces adapter impedance without forcing applications onto a particular web framework.
F0 establishes approved architecture decisions, not an implemented application. The owner separately accepted the F0 phase on 2026-12-21.
