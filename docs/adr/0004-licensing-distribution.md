# ADR 0004 — Licensing and distribution

**Status:** Accepted by owner (2026-12-21, Q10).

## Decision

Use MIT for the framework, consistent with the engine repository, and choose individual application
licenses separately. Preserve commercial and proprietary application options. Evaluate third-party
dependency licenses, retain applicable notices, and keep dataset/customer-model rights separate.
Publish mature versioned npm packages only after release acceptance; preserve portable documented
model and run formats.

## Alternatives and consequences

A proprietary framework or reciprocal license could restrict reuse but would reduce flexibility for
downstream applications. MIT permits broad reuse, including commercial reuse by others; maintaining
a public repository is not itself a license grant. Engineering limitations and validation claims are
documented independently of software warranty disclaimers.

See [LICENSE](../../LICENSE) and [Q10 acceptance](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7902589549).
