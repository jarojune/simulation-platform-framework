# F1 plan review decisions

All seven review decisions accepted; six as recommended and F1-D5 revised. The consolidated [F1 plan](../phase-f1-plan.md) was [formally approved](https://github.com/jarojune/simulation-platform-framework/pull/2#issuecomment-7919806826); F1.0 may commence. This is a planning decision
record, not an implementation review or release acceptance report.

| ID | Topic | Decision | Summary | Evidence |
| --- | --- | --- | --- | --- |
| F1-D1 | Package structure | Accepted | Two private workspace packages, one-way typed boundaries, no premature publication. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/2#issuecomment-7914530415) |
| F1-D2 | Tooling and schema validation | Accepted | Strict upstream-aligned tooling, reproducible pins, pnpm verify, runtime schema validation; confirm tools at F1.0. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/2#issuecomment-7916570880) |
| F1-D3 | Data contracts and schema evolution | Accepted | Eight common versioned contracts, domain payloads, runtime schemas, immutable history and explicit migrations. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/2#issuecomment-7918533748) |
| F1-D4 | Model identity, immutability and units | Accepted | Stable opaque IDs, runtime-immutable revision/request, canonical engine units, original inputs/defaults, no silent changes. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/2#issuecomment-7918714050) |
| F1-D5 | Registry and capability management | Revised and accepted | Manifest-driven explicit registry, exact pinned versions, native-first, scoped physical validation evidence references; eventual reusable validation service. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/2#issuecomment-7918974678) |
| F1-D6 | Adapters and fixture verification | Accepted | Deterministic projection and mapping, two structurally distinct synthetic fixtures, precision/diagnostics/evidence, production refusal. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/2#issuecomment-7919190849) |
| F1-D7 | Sequence and acceptance gates | Accepted | F1.0–F1.5 with ten criteria, scoped work, formal F1.0 tool choices and F1 completion approval, distinct findings and priorities. | [Owner decision](https://github.com/jarojune/simulation-platform-framework/pull/2#issuecomment-7919331080) |

F1-D5 adds scoped physical validation evidence references to F1 contracts and progressively
reusable physical validation infrastructure to the [roadmap](../roadmap.md), preserving distinct
engine and application validation responsibilities. No validation studies are implemented in F1.
F1-D7 adds AC-09 evidence management among the ten criteria. No F1 code has started.
