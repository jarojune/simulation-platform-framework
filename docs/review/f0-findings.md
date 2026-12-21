# F0 architecture review — findings and decisions

Review completed 2026-12-21. Nine recommendations accepted unchanged; Q5 revised and accepted.
All ten decisions are recorded in [PR #1](https://github.com/jarojune/simulation-platform-framework/pull/1).
The decisions and final F0 phase were explicitly accepted on 2026-12-21.
[Formal owner acceptance](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7912906062).

| Question | Topic | Decision | Approved finding | Evidence |
| --- | --- | --- | --- | --- |
| 1 | Repository boundaries | Accepted | Independent repositories, downward dependencies, tested versioned interfaces and demonstrated reuse. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7896162893) |
| 2 | Modules | Accepted | Eleven logical modules, small codebase, typed interfaces, automated boundary checks, UI/storage/AI independence. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7896203873) |
| 3 | Technology | Accepted | Strict ESM TypeScript, Node 24, pnpm with pins and lockfile, upstream runtime and portable JSON; defer other stack choices. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7896266037) |
| 4 | Contracts | Accepted | Versioned common contracts and domain schemas (not universal graph), runtime validation, SI units, stable IDs, precision, immutable records and migrations. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7896370096) |
| 5 | Engine integration | Revised and accepted | Native engines first; extension/new candidate assessment, gap register; external production exceptions need explicit approval; external verification references encouraged. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7896514406) |
| 6 | Execution and persistence | Accepted | Separate status/usability; immutable inputs and records, portable import/export, original versions, scoped reproducibility, local execution, cancellation and failure handling. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7901816195) |
| 7 | Verification | Accepted | Separate engine/framework/app responsibilities, scale-aware tolerances, diagnostics, applicable CI before merge and physical evidence for predictive claims. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7901904187) |
| 8 | AI | Accepted | Optional provider-independent orchestration, deterministic validation, approved actions, provenance and evidence; bounded autonomy deferred until safeguards are demonstrated. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7902039365) |
| 9 | Phase gates | Accepted | Capability-based milestones, parallel work when possible, bounded water case and thermal reuse, formal phase review and owner approval, separate findings/priorities. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7902411782) |
| 10 | Licensing | Accepted | MIT framework, application licenses independent, dependency notices and separate data rights, release acceptance before packages. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7902589549) |

Q5 [initial discussion](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7896484691)
is retained in the PR history.

## Current implementation findings

- F0 contains repository documentation, governance, a planned package workspace, MIT license and
  automated foundation checks. It contains no production simulation packages, engine integrations,
  application UI or numerical validation.
- The closeout revision passed 3 local foundation tests, 20 file read-back checks and
  [GitHub Actions](https://github.com/jarojune/simulation-platform-framework/actions/runs/50737063277).
  Recheck the final acceptance-only documentation revision before merge.
- The review establishes an approved architecture in principle, not demonstrated application
  readiness, numerical accuracy or measured physical validation.
- Upstream engines and their verification evidence remain independently governed. Concrete
  framework schemas and compatibility-tested releases are later deliverables.

## Closeout gate

The closeout revision consolidates decisions into the [foundation](../foundation.md),
[ADRs](../adr/README.md), [roadmap](../roadmap.md) and [verification strategy](../verification.md).
The owner explicitly accepted the F0 phase and authorized merge after final verification.
F1 implementation is not authorized until the detailed plan is approved. See separate [future priorities](f0-future-priorities.md).
