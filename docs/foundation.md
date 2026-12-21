# Platform Foundation Architecture and Requirements Specification

Status: **F0 formally accepted** | Revision: 0.3 | 2026-12-21

Decision evidence: [F0 review findings](review/f0-findings.md).

## 1. Purpose and scope

Provide common engineering application infrastructure so specialist products reuse verified engines
and workflows without moving application concerns into the physics repository. First prove a
bounded water-network workflow, then demonstrate reuse in thermal modeling. Do not begin with a
general multiphysics workbench. The framework is not a new solver, an engine certification
authority, a design approval system or a replacement for engineering judgment.

## 2. Repository ownership and dependency direction

```mermaid
flowchart TD
  Apps["Specialist applications: water / thermal"] --> Platform["Platform framework"]
  Platform --> Adapter["Engine adapter boundary"]
  Adapter --> Engine["Released simulation engines + runtime"]
  Adapter -. alternative host .-> Protocol["simengr JSON protocol"]
  Platform --> Data["Run store / artifacts"]
  AI["Optional AI gateway"] --> Platform
```

Applications own domain UI, workflows, component presentation and product release decisions.
Framework packages own common model editing contracts, orchestration, validation, run persistence,
result access and shared components. The engine repository owns equations, numerical algorithms,
engine contracts, verification records and replay. No reverse dependency is allowed. Adapters must
not introduce alternative physical computations or modify engine tolerances. Maintain independent
releases and versioned, compatibility-tested interfaces. Application requirements inform upstream
engine development without reversing software dependencies. Introduce shared services based on
demonstrated reuse, not speculative generalization.

## 3. Logical architecture and package boundaries

| Module | Responsibility | Phase |
| --- | --- | --- |
| contracts | Versioned project/model/run/result/diagnostic interfaces and schema boundaries | F1 |
| model | Editable model graph or domain model, stable IDs, domain component registry, undo/redo | F1/F3 |
| engines | Discover and select pinned engines; adapt manifests, input, outputs and diagnostics | F1/F2 |
| execution | Run lifecycle, immutable request, cancellation, execution transport, progress | F2 |
| persistence | Model revisions, immutable run records, artifact retrieval, import/export | F2 |
| validation | Schema, topology, units, envelope, result usability and evidence status | F1/F2 |
| visualization | Result tables, plots and reusable editor/diagram primitives | F3 |
| reports | Traceable tables, units, assumptions, provenance and evidence references | F3 |
| studies | Scenario comparisons, sweeps, sensitivity and optimization orchestration | F4 |
| coupling | Explicit exchange contracts, units, convergence and error reporting | Later |
| ai | Provider-neutral gateway, tool policy, structured proposals, evaluation | F4+ |

These are logical modules, not an instruction to publish eleven packages immediately. Start with
contracts and an adapter boundary; split only when the dependency boundary is useful. UI imports
contracts and services; domain-agnostic services must not import UI, browser APIs or application
code. Infrastructure implements ports rather than forcing storage/provider choices into contracts.
Use explicit typed interfaces and automated dependency checks; keep essential engineering workflows
independent of AI. Add package boundaries only when justified by reuse or separation of concerns.

## 4. Approved technology direction

- TypeScript with strict checking and ESM; pnpm workspace; Node LTS, compatible with upstream.
  Node 24 LTS development baseline; test runtime compatibility against supported engine versions.
  Pin dependencies and commit a reproducible pnpm lockfile when F1 introduces dependencies.
- Use released, pinned @simengr packages and the upstream runtime; browser-first execution through
  a worker when appropriate. A Node/service host remains possible. No source duplication.
- React and Vite are candidate web UI tooling; select during the F3 product spike, not F0.
- Use portable versioned JSON schemas and files for initial persistence; defer database choice
  until requirements for collaboration, scale and access control exist.
- Node test runner or upstream-compatible tooling for pure contracts; browser integration tests
  when a UI exists. Add TypeScript compiler, lint, formatting and dependency checks with F1.
- Keep dependencies minimal, core browser-independent and contracts browser-compatible, with
  language-neutral interfaces. Alternative languages require demonstrated benefit.
- Defer cloud, database, UI, desktop/mobile, distributed execution, AI provider and package publication
  decisions until justified. Framework license: MIT; application licensing is separate.

## 5. Requirements and acceptance evidence

| ID | Requirement | Evidence / exit condition |
| --- | --- | --- |
| ARCH-01 | Enforce repository dependency direction; no embedded physics solver. | Dependency boundary checks and adapter review. |
| MOD-01 | Versioned model revisions, stable element IDs, explicit inputs/assumptions and SI conversion. | Roundtrip, migration, invalid-input and unit tests. |
| ENG-01 | Discover engine/version/contract, schema and capabilities; reject unsupported combinations. | Manifest fixture and actual engine compatibility tests. |
| ENG-02 | Prefer native engines; register capability gaps and assess upstream extension/candidate before external runtime integration. | Candidate register and explicit owner approval for exceptions. |
| VAL-01 | Validate schema, references, topology and applicable engine envelope before a run. | Invalid model tests; diagnostics identify fields/elements. |
| RUN-01 | Immutable validated run requests; pin engine/runtime version and execution options, including seed. | Request mutation and repeat/replay tests. |
| RUN-02 | Explicit lifecycle and terminal outcome; retained cancellation/failure diagnostics. | State-transition, timeout and cancel tests. |
| RES-01 | Map full-precision outputs to stable element IDs; keep display floats separate. | Ordering/reversal tests and precision comparison. |
| PROV-01 | Preserve original engine run record, model revision, engine and runtime IDs/version, environment and evidence reference. | Export/import and reproducibility test. |
| VAL-02 | Preserve solver/ledger/envelope diagnostics; do not equate completion with trustworthy output. | Nonconverged and out-of-envelope fixtures. |
| VAL-03 | Reference scope-specific measured validation evidence; support reusable validation studies in later phases. | Evidence-reference contract tests in F1; measured-data comparison and validation workflow evidence in later phases. |
| VIZ-01 | Accessible inputs, result tables/plots with units, warnings and selection by element ID. | UI workflow and result mapping tests. |
| REP-01 | Reports trace back to immutable inputs, result artifacts and evidence claims. | Report provenance and precision review. |
| AI-01 | AI proposes structured actions only through authorized tools and requires approval for changes/runs. | Policy, invalid proposal, approval and prompt-injection tests. |

## 6. Contracts and data

Approved conceptual platform-level records (concrete schemas in F1): Project (ID, schema version, metadata); ModelRevision (immutable
ID, parent revision, component stable IDs, domain payload, units/assumptions); RunRequest (revision,
engine/version/contract, params, explicit model, approved actions/input history, seed, solver/time
settings); RunRecord (request, status, runtime/host versions, diagnostics, original upstream record,
result references and evidence links); Study (base revision, scenario definitions, run IDs).

Define these concretely in F1, with runtime schema validation, schema versions, explicit migration
and backward-compatibility policy. Preserve immutable historical revisions and run records. Use
canonical SI at engine boundaries (or specifically documented dimensionless/reduced units per engine)
and selectable display units. Permit domain-specific schemas; do not require a universal graph. Platform editor
metadata is separate from the engine's structured model; the adapter deterministically projects
the latter and stores the element-ID to output-index mapping. Preserve engine numeric encoding,
including documented special values; reject invalid or nonfinite physical inputs unless the engine
contract explicitly permits them. Never interpret display snapshots as full-precision results.

### Upstream compatibility

The upstream [contract additions](https://github.com/jarojune/simulation-engine-repository/blob/main/docs/adr/0027-model-input-and-results.md)
specify `manifest.modelInput` (JSON Schema subset plus examples), model fixed for a run, and
per-element `results` with declared units/dimensions and array order. Respect the manifest and
the versioned kernel/runtime APIs rather than invent a competing engine protocol. The
[solver ledger ADR](https://github.com/jarojune/simulation-engine-repository/blob/main/docs/adr/0028-solver-ledger-class.md)
defines solver tolerance and a not-converged diagnostic. Surface those without weakening bounds.
The [simengr protocol](https://github.com/jarojune/simulation-engine-repository/blob/main/docs/protocol.md)
defines JSON lines, protocol version 1, and special numeric representations.

As of F0 review, upstream README describes some Phase 4/5 capabilities as unreleased.
Use explicitly marked fixtures or mock adapters during early development. Pin and record actual
released versions and verify real integration before a product claim. The framework may add
metadata around engine run records but must not replace their replay format. Treat manifests as the
authoritative description of declared engine capabilities; distinguish those from platform-tested
capabilities. Compatibility-test pinned releases before upgrades; never silently substitute an engine
or version on replay.

### Native-engine-first policy

For a capability gap, first assess existing native engines, then an upstream extension, then a new
engine candidate. Register the gap and candidate with engineering scope, governing physics, numerical
methods, verification/validation plan, feasibility, reuse and priority in the
[capability-gap register](engine-candidates.md). External software may provide independent numerical
references. A production external engine dependency is an exception requiring explicit owner approval
after native-candidate assessment, licensing and integration/evidence review. External engines cannot
inherit native verification status. Maintain extensible adapters without prioritizing external integration.

## 7. Execution workflow

1. Create/edit a domain model; save a revision and explicit assumptions.
2. Resolve engine and contract; project model to engine input and validate; show warnings/errors.
3. Approve a run request; capture immutable inputs and version identifiers.
4. Execute through the adapter and upstream driver or protocol; retain progress and diagnostics.
5. Store results and original run record together; link engine evidence and environment.
6. Display/report units, assumptions, limitations and result usability. Compare scenarios only
   with compatible definitions and precision.

Job state (queued/running/completed/failed/cancelled) is separate from usability (unassessed,
usable within stated scope, warning, unreliable). A completed job can be unreliable. Preserve
full-precision results, native run record where supported, runtime/framework/environment versions,
configuration, seed and applicable generator state, time, diagnostics and evidence links. Support
portable import/export and replay with original versions. Separate input, execution, numerical and
bitwise reproducibility from report traceability; claim only tested guarantees. Provide asynchronous
execution, progress, cancellation, timeouts and partial failure handling incrementally. Local
execution must not require cloud services; storage remains behind a replaceable interface, with
remote/concurrent/distributed execution added only as justified.

## 8. AI architecture and controls

An optional model gateway normalizes provider requests; a context layer retrieves only approved
model revisions, manifests and relevant evidence; a tool registry describes typed actions; an
orchestrator proposes plans, asks clarifying questions and obtains explicit confirmation for
model mutations and execution. Trusted framework tools validate and execute. AI never supplies
solver outputs, alters engine tolerances, silently supplies missing physical assumptions, or
promotes unsupported conclusions. Reports attribute AI-generated narrative and cite actual run
artifacts. Store approval and tool outcomes; redact secrets and avoid transferring confidential
model contents to providers without authorization. AI must be optional: core workflow works without it.

Authority levels: (1) read-only advisory; (2) drafting proposals that require approval before mutation;
(3) execution of explicitly approved simulations or authorized bounded studies; (4) bounded autonomous
workflows only after safeguards are demonstrated and the owner approves scope and constraints. Record
approvals and tool outcomes, test policy and prompt injection, and ground reporting in actual runs.
AI may identify capability gaps under the native-engine-first policy. F1–F3 contracts accommodate
future AI without AI dependencies; principal AI functionality begins in F4.

## 9. Nonfunctional requirements

Reproducibility is scoped to tested engine versions, runtime and environments; do not promise
cross-host bitwise agreement beyond upstream verified guarantees. Keep pure transformations
deterministic, track timeouts and resource limits, use accessible labels and units, avoid vendor
lock-in, validate imported payloads, isolate untrusted execution, protect secrets and require
reviewed dependencies. No remote upload by default for local models. Define performance and
scale budgets using the reference workflow, rather than claiming an unmeasured capacity.

### Physical validation infrastructure (F1-D5)

The framework will support measured-data validation studies and evidence handling as reusable
services, progressively per the roadmap. Reference scoped evidence rather than a blanket validation
status; distinguish engine physical model validation from application model/use-case validation.
F1 establishes reference contracts only. See [verification strategy](verification.md).

## 10. Governance, licensing and remaining decisions

All ten F0 architecture decisions and the final F0 phase have been explicitly accepted by the owner.
See the [formal acceptance](https://github.com/jarojune/simulation-platform-framework/pull/1#issuecomment-7912906062). See the [ADR register](adr/README.md), [review findings](review/f0-findings.md),
[roadmap](roadmap.md) and [verification strategy](verification.md). License the framework under MIT;
choose application licenses separately and review dependencies and notices. Dataset and customer-model
rights remain separate; package publication requires release acceptance. No engineering warranty or
physical validation claim follows from the software license.

Before F1 implementation, agree the detailed phase plan and measurable criteria. Agree released engine
versions and bounded reference cases at the relevant F2/F3 gate. Exact schemas, dependency versions,
UI/storage/provider selections and advanced features remain future decisions, not unresolved F0 decisions.
