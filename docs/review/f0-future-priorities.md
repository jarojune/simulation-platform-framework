# Future development priorities after F0

This is a planning record, not findings about implemented functionality or an approved detailed
F1 work plan. The phase gates in the [roadmap](../roadmap.md) govern acceptance.

| Priority | Proposed work | Timing |
| --- | --- | --- |
| 1 | Prepare detailed F1 plan, measurable acceptance criteria, dependency/version choices and owner decisions. | Before F1 |
| 2 | Establish strict TypeScript/pnpm workspace, lockfile, lint, formatting, build and dependency checks. | F1 |
| 3 | Define schema versions, common contracts, units, stable IDs, runtime validation and migration strategy; test negative cases and fixture adapter. | F1 |
| 4 | Pin appropriate released engine and implement real execution, diagnostics, lossless mapping, portable persistence and replay. | F2 |
| 5 | Agree bounded water reference case; build end-to-end workflow with traceable results, then demonstrate thermal reuse. | F3 |
| 6 | Add studies and provider-independent controlled AI with evaluation and authorization. | F4 |
| 7 | Add advanced optimization, calibration, uncertainty, coupling and product editions after separate evidence review. | F5+ |

Deferred decisions: exact package versions, concrete schemas, UI stack, storage backend, hosting,
desktop/mobile, AI provider, distribution scope, and reference engine/case versions. Address them
at relevant phase gates. For application capability gaps use the [candidate register](../engine-candidates.md).
