# F1.2 — Versioned records and immutable revisions

The owner [accepted F1.1](https://github.com/jarojune/simulation-platform-framework/pull/4#issuecomment-7932740036).
This step implements the [plan](phase-f1-plan.md) through the private workspace APIs.

## Public API

After `pnpm build`, import `schemas` and record types from `@platform/contracts`.
Use `parseRecord` from `@platform/core` for untrusted, already decoded JSON data.
The returned object is a recursively frozen copy. A ContractError carries a stable code
and a JSON Pointer to the affected value or enclosing object.

```ts
import { parseRecord } from "@platform/core";

const project = parseRecord("Project", {
  kind: "Project", schemaVersion: 1, projectId: "demo",
  metadata: {}, revisionIds: [], studyIds: []
});
```

| Record | Responsibility |
| --- | --- |
| Project | Metadata and unique references to revisions and studies |
| ModelRevision | Stable component IDs, parent, domain payload, assumptions, units and separate editor metadata |
| EngineDescriptor | Exact engine identity, manifest and schema sources, fixture flag, declared capabilities and platform test status |
| RunRequest | Engine, revision, resolved settings, inputs, seed and ordered actions with approval references |
| Diagnostic | Native data and code, severity, blocking status, source and location |
| ResultEnvelope | Numeric results with optional ordered IDs and a distinct collection of visualization samples |
| RunRecord | Request, status, usability, diagnostics, environment and artifact references |
| Study | Scenario and request references |

The build generates standalone ESM validators with Ajv 8.20.0 from trusted JSON Schema
2020-12 definitions. Register the full schema set together when using the raw schemas
because RunRecord references RunRequest and Diagnostic by local URN. The public parser
also checks cross-field rules. Remote loading, coercion and default insertion are disabled.
Versions are independent of npm releases. Compatible additions require documentation.
Breaking changes require a new schema version and explicit converter. No legacy converter
ships here. The synthetic migration test exercises caller-supplied source validation and
target revalidation. Ordinary parsing rejects unknown versions.

## Identity and evidence

Create one `revisionLine(nextId)` per linear history. Supply a fresh revision ID factory
and stable component IDs in each draft. Renaming and reordering preserve supplied IDs.
An ID removed from a successful revision stays retired for that line. History is in memory.
The caller owns identity across restarts or branches. Full domain payload consistency,
external reference resolution, unit compatibility and projection belong to F1.3.

EngineDescriptor, RunRecord and ResultEnvelope require an evidence list and an explicit
physical validation status. With no evidence use an empty list and either
`not-established` or `not-applicable`. A `referenced` status requires matching physical
evidence with engine identity, engine or application target, scope, phenomenon, dataset,
source, conditions, range, measurement uncertainty, criteria, metrics, results and limitations.
Integration and numerical references cannot establish that status. The parser checks the
reference structure and engine identity. Scientific validity and applicability require review
of the underlying study. All examples use synthetic data.

## Verification and limits

- AC-03 and AC-04 (MOD-01, PROV-01, RUN-01) cover all eight records, explicit migration,
  frozen copies, invalid versions, ID reuse and caller mutation. The typecheck also compiles
  a consumer against built declarations.
- AC-07 and AC-09 (RES-01, VAL-03) cover result shape and evidence references only.
  Adapter mapping and provenance propagation remain F1.4 work.
- Each snapshot allows depth 64, 100,000 values and four million UTF-16 code units
  across keys and strings. These initial limits apply after decoding. Hosts must bound
  incoming bytes before parsing. Only plain JSON data is supported. The in-memory copy
  preserves signed zero. Ordinary JSON serialization loses its sign. Native tagged values
  remain opaque data. There is no replay codec or general engine schema validator here.
- A local Chromium 158 smoke test imported the built core under a self-only script policy,
  accepted a project, rejected version 2 and confirmed dynamic code execution was blocked.
  This one-browser probe is separate from the Node CI suite.
