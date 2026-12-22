# F1 closeout review

**Accepted on 2026-12-22** — The owner accepted the F1 headless framework within the [approved scope](../phase-f1-plan.md).
The owner [accepted F1.4](https://github.com/jarojune/simulation-platform-framework/pull/7#issuecomment-7952693894)
on 2026-12-22. The [merged baseline](https://github.com/jarojune/simulation-platform-framework/commit/cf67ac603f30838d257191a393ddaec5a962e511)
contains the implementation through F1.4. F1.5 adds conformance tests and review records.
Review [future priorities](f1-future-priorities.md) separately.

## Findings against the F1 gate

The nine technical criteria have supporting evidence within F1 scope. The owner accepted the phase after all 44 tests and CI passed.
The table links each criterion to executable evidence. Read the result column as a statement
about the tested paths only.

| Criterion | Requirement IDs | Evidence | Result within scope |
| --- | --- | --- | --- |
| AC-01 | ARCH-01 | [Workspace](../../tests/workspace.test.mjs), [CI](../../.github/workflows/foundation.yml) | Frozen install, strict compilation, lint, formatting, boundaries, public imports, build and tests use the same commands locally and in CI. |
| AC-02 | ARCH-01 | [Negative import graph](../../tests/workspace.test.mjs), [rules](../../.dependency-cruiser.cjs) | Deliberate reverse, deep source, Node and circular imports trigger errors. Production packages contain no solver. |
| AC-03 | MOD-01, PROV-01 | [Contracts](../../tests/contracts.test.mjs), [public types](../../tests/types.ts) | All eight schema families exercise roundtrip, missing and unknown fields, invalid versions and frozen copies. A synthetic converter tests explicit migration. |
| AC-04 | MOD-01, RUN-01 | [Identity](../../tests/contracts.test.mjs), [revision workflow](../../tests/conformance.test.mjs) | Renaming, reordering, retired IDs, immutable copies and stale results across revisions are covered. |
| AC-05 | MOD-01, VAL-01 | [Domain checks](../../tests/validation.test.mjs) | Network and scalar fixtures exercise topology, IDs, required assumptions, dimensional mismatch, unsupported units, finite values and tolerance-based conversions. |
| AC-06 | ENG-01, ENG-02 | [Selection](../../tests/adapters.test.mjs), [gap register](../engine-candidates.md) | Duplicate, incompatible and production-intent fixture selections fail. The native-first escalation process was reviewed separately. No external engine was introduced. |
| AC-07 | RES-01, RUN-01 | [Mapping](../../tests/adapters.test.mjs), [workflow](../../tests/conformance.test.mjs) | Both fixture requests are deterministic. Reordered IDs, declaration checks, copied Float64 values, signed zero and stale outputs are exercised. |
| AC-08 | VAL-02 | [Warnings](../../tests/validation.test.mjs), [failure paths](../../tests/conformance.test.mjs) | Explicit inputs and native warnings survive preparation. Both nonconverged fixtures preserve ledger data and withhold usable results. |
| AC-09 | VAL-03, PROV-01, ENG-01 | [Negative evidence cases](../../tests/contracts.test.mjs), [scope propagation](../../tests/conformance.test.mjs) | Missing, incomplete and mismatched evidence is handled explicitly. Integration, numerical and both physical evidence scopes retain their qualifications through mapping. |
| AC-10 | All F1 scope | [Traceability](../../tests/conformance.test.mjs), [documentation links](../../tests/foundation.test.mjs) | Review materials prepared. The automated check compares IDs and requirement assignments with the plan. Owner acceptance recorded below. |

## Reproduction and limits

Use Node 24.24.0 and pnpm 10.28.0. From a clean checkout run the [workspace checks](../../README.md#workspace-checks).
The full suite contains 38 existing tests and six additional checks. Run `pnpm conformance`
for the six focused checks alone. CI status belongs to the exact commit under review.
Automated traceability checks cannot determine the scientific quality of evidence or grant approval.

- [Records](../f1-2-contracts.md) preserve identity in one in-memory lineage. Ordinary JSON
  serialization loses signed zero. F1 does not establish durable replay.
- [Projection](../f1-3-validation.md) supports selected length and time units. The upstream
  kernel is a fixture dependency. The timer and network use synthetic thresholds.
- [Adapters](../f1-4-adapters.md) exercise contract 2 with fixed synthetic results.
  ENG-01, RUN-01, RES-01 and PROV-01 cover their planned F1 portions only.
  No released engine execution, runtime lifecycle, numerical accuracy or measured
  physical validation is certified. Registry entries describe declared capabilities.
- The [tooling review](../verification.md) documents the scoped lint dependency override
  and limited Chromium probe. Browser coverage is separate from Node CI.

## Owner decision

[Formal acceptance](https://github.com/jarojune/simulation-platform-framework/pull/8#issuecomment-7964687247) on 2026-12-22 closes AC-10 for [reviewed commit 6129181](https://github.com/jarojune/simulation-platform-framework/actions/runs/51069946365). The owner authorized the merge and preparation of F2 for review.
