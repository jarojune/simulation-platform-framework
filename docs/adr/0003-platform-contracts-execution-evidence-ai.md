# ADR 0003 — Platform contracts, execution, evidence and AI

**Status:** Accepted by owner during F0 review (Q4, Q6–Q8).

## Decision

Use common versioned project/revision/run/result/provenance contracts with domain-specific payloads
and runtime validation, stable IDs, canonical engine units, immutable revisions and explicit
migration policies. Retain native run records and full-precision results; separate job outcome from
result usability. Support portable local persistence, bounded reproducibility claims, and replay
with original engine versions. Keep infrastructure replaceable.

Separate engine numerical verification, framework integration verification and application physical
validation. Require applicable CI, traceable criteria and diagnostics; distinguish different
evidence types and verified ranges.

Make AI optional, provider-independent, evidence-grounded and mediated by deterministic validation
and authorized tools. Require approval for mutations and execution; defer bounded autonomous
workflows until safeguards and authorization are established.

## Consequences

The platform can evolve independently of engine formats and hosting infrastructure without
discarding historical evidence. Additional integration tests and explicit authorization are
necessary; neither AI nor successful execution implies physical validity. Concrete interfaces and
tests belong to the relevant phases.

See [foundation](../foundation.md), [verification strategy](../verification.md) and
[review findings](../review/f0-findings.md).
