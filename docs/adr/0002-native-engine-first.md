# ADR 0002 — Native-engine-first integration

**Status:** Accepted by owner during F0 review (Q5).

## Context

Specialist applications expose capability gaps. External software can be useful for independent
reference calculations, but production dependencies may create duplication and complicate evidence,
licensing and reproducibility.

## Decision

1. Reuse a compatible native engine where available.
2. Assess an upstream extension, then propose a new native engine candidate if needed.
3. Record the gap and candidate in the [register](../engine-candidates.md); assess physical scope,
   methods, feasibility, verification and validation, reuse and priority.
4. Use external software as a reference when appropriate. Integrating an external production
   dependency is exceptional and needs explicit owner approval after native-candidate assessment.
5. Keep standardized, manifest-driven adapters, pinned versions, compatibility tests, native
   precision, diagnostics and evidence; never silently substitute engines. External engines do not
   inherit native verification status.

## Alternatives and consequences

Direct external integration may meet an immediate need but weakens the incentive to grow the
native engine collection and introduces additional runtime, licensing and verification obligations.
A native-only prohibition would remove a useful exception path. The accepted approach prioritizes
the engine repository while preserving extensibility and explicit exception governance.

Decision evidence: [Q5 discussion](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7896484691)
and [Q5 acceptance](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7896514406).
