# F1 implementation plan — core framework

**Status:** Seven review decisions accepted; formal plan approved | Revision 0.3 | 2026-12-21

F0 is formally accepted. The seven F1 review decisions are [recorded](review/f1-plan-decisions.md),
including the revised physical validation policy. The owner [formally approved](https://github.com/jarojune/simulation-platform-framework/pull/2#issuecomment-7919806826) this
consolidated plan and commencement of F1.0. Tool/dependency choices require owner sign-off before adoption.

## 1. Objective and scope

Create a small, headless, strict TypeScript foundation: versioned contracts, runtime validation,
model-revision and stable-ID handling, units/engine-input mapping, manifest-driven registry and
a deterministic fixture adapter. Establish repeatable developer and CI checks. This phase ends
at a validated, prepared run request and a tested adapter boundary; it does not establish a
production simulation runtime or numerical accuracy.

In scope: ARCH-01, MOD-01, ENG-01 (fixture/contract portion), ENG-02, VAL-01 (declared schema,
references, topology and envelope), RUN-01 (immutable prepared request), RES-01 (fixture
mapping), PROV-01 (record shape only), VAL-02 (diagnostic propagation on fixtures), and VAL-03
(scope-specific physical validation evidence references, not physical validation studies).
Actual run lifecycle, timeouts/cancellation, real engine execution, artifact persistence/replay,
cross-host verification, UI, reporting, studies, AI tools, coupling and package publishing are
out of scope and remain later phases, as do measured-data validation studies and optimization. No new physics or numerical algorithms.

## 2. Upstream dependency and compatibility inventory

Inspect and record released engine/kernel/runtime package identities, exact versions, exports,
contract support, manifest evidence paths and licenses at step F1.0. Pin the upstream commit
used for documentary fixtures, separately from the verified published package version.
Never equate a version in a source package.json with a published release.

Baseline evidence from the [engine repository](https://github.com/jarojune/simulation-engine-repository):
the README describes contract v2 engines, published thermal/stochastic engines, and some
Phase 4/5 features (structured model input, full-precision element results, solver ledgers,
run records and protocol) as unreleased. The source kernel package declares 0.3.0 and runtime
0.1.0; do not assume those versions contain all unreleased features. Recheck on implementation.
[ADR 0027](https://github.com/jarojune/simulation-engine-repository/blob/main/docs/adr/0027-model-input-and-results.md)
defines optional modelInput, schema subset, fixed-per-run model and ordered results arrays.
[ADR 0028](https://github.com/jarojune/simulation-engine-repository/blob/main/docs/adr/0028-solver-ledger-class.md)
defines not-converged and solver ledger semantics. Inspect the
[protocol](https://github.com/jarojune/simulation-engine-repository/blob/main/docs/protocol.md)
for special numeric encoding and boundary behavior. No external production engine dependency.

F1 fixtures may model documented unreleased behavior but must carry source commit/version,
capability status and conspicuous fixture labels, and cannot satisfy real integration acceptance.
Pin an actually released package only if needed; select and verify the F2 real-engine baseline
separately. Record genuine engine gaps in the native-engine-first register, not local workarounds.

## 3. Accepted workspace and dependency policy

Start with two internal private workspace packages (no npm publication):
`packages/contracts` and `packages/core`. Contracts hold JSON-compatible domain-neutral types,
schema definitions and diagnostic vocabulary. Core contains model/validation and registry/adapter
modules, depending on contracts only within the platform. Domain-specific fixture validators and
adapters live in tests/fixtures; no production hydraulic or thermal model implementation in F1.
Share no source across repositories. Prefer named imports, explicit public exports, no import of
package internals, no cycles, no UI/DOM, Node-only APIs, storage, network or AI dependencies in
portable core. Node built-ins permitted in tooling/test harness. Adapter integration can depend on
pinned released upstream packages in F2.

Use strict ESM TypeScript, Node 24, pnpm workspace with exact package-manager/dependency pins,
frozen lockfile install, declarations and deterministic builds. Prefer tooling aligned with the
engine repository: TypeScript, ESLint + TypeScript ESLint, Prettier, and dependency-cruiser or
equivalent automated import checks; Node test runner on built JS, or Vitest if test needs justify
it. Evaluate a standards-compliant JSON Schema 2020-12 validator (e.g. Ajv 2020) versus an upstream
public validation API. Reuse upstream validation for engine schemas where available. Do not silently
ignore schema keywords, or reimplement a general-purpose validator; pin/review any runtime library,
test browser compatibility, disable coercion/default insertion, unexpected field removal and remote
schema resolution. Establish `pnpm verify` before implementing core functionality. Exact
tool versions, published availability, peer dependencies and licenses verified in F1.0 before adoption.

## 4. Accepted contract direction and invariants

The eight record types are accepted; concrete names, fields and wire shapes are refined in F1, with schema IDs and `schemaVersion: 1` managed independently of
package versions. Runtime validation is required at every trust boundary.

| Record | Minimum contents/invariant |
| --- | --- |
| Project | project ID, schema version, metadata, references to model revisions/studies; no embedded mutable engine state |
| ModelRevision | revision ID, project ID, parent revision (optional), domain schema ID/version, stable component IDs, immutable domain payload, explicit assumptions, units and editor metadata separate from solver input |
| EngineDescriptor | engine ID, exact version, contract version, manifest/schema provenance, declared capabilities and platform-tested status, evidence references, fixture flag |
| RunRequest | run/request ID, exact revision and engine version/contract, explicit projected model where supported, resolved parameters, initial/boundary conditions where applicable, seed, settings and ordered approved actions/input events; immutable validated snapshot |
| Diagnostic | stable code, severity, blocking status, source, field/element pointer, message, optional numerical value/unit; preserve native codes and data |
| ResultEnvelope | result keys, declared quantity/unit, full-precision values, optional stable element IDs, metadata; visualization samples distinctly typed |
| RunRecord | request, terminal outcome or lifecycle status, separate result usability, native record/artifact references, versions/environment/evidence; no store implementation |
| Study | minimal versioned scenario/run reference contract only; no sweep execution |

IDs are opaque stable strings; use supplied ID factory at creation boundaries, reject empty and
duplicate IDs and invalid references. Reordering or renaming an element cannot change identity.
Revisions immutable by validated deep copy and read-only APIs, not merely TypeScript readonly.
Never reassign a deleted identifier to an unrelated component. Do not derive semantic identity from
array position. Domain payloads are validated through a
registered domain-specific schema/validator rather than a mandatory universal graph. A change
to physical inputs creates a revision/run; editor-only metadata never leaks into engine inputs.
Require explicit assumptions and actual resolved defaults before run preparation; retain original
inputs, display units and documented default provenance. Do not silently correct invalid inputs.

Schema policy: JSON Schema as data, explicit local IDs/version, reject unknown versions; no silent
migration, data loss or automatic coercion. Additive compatible updates documented; breaking
changes require a new schema version and explicit tested migration. No fake legacy format; test
unknown-version refusal and a migration mechanism with synthetic fixtures if appropriate.
Reject unknown fields in platform record schemas where controlled; preserve opaque engine-native
payload exactly, not via lossy JSON serialization. Bound sizes/depth for untrusted imports; reject
prototype-dangerous keys and remote refs; stable diagnostics using JSON Pointer/element IDs.
Use upstream numeric representation for native records (including tagged special numeric values
where contract permits). Nonfinite physical input rejected unless explicitly permitted; reject
ambiguous numeric strings and missing required values. Distinguish missing result from zero.

### Evidence references (F1-D5 addition)

Define a reusable versioned evidence-reference schema within the eight common contracts (not a
ninth top-level record). EngineDescriptor, RunRecord and ResultEnvelope can reference relevant
evidence; preserve actual provenance through adapters. Distinguish declared capability,
platform integration verification, engine numerical verification and scoped physical validation;
none implies another. Separate engine model validation from application-specific model validation.

For measured validation, support evidence references containing engine/version, phenomenon and
model/application scope, dataset/source, documented conditions and validated range, measurement
uncertainty, predefined criteria, metrics/results and limitations. Evidence may be absent: mark
not established or not applicable rather than false assurance. A reference is not a new validation
claim. Test valid, incomplete, mismatched and missing evidence, and preserve qualification on
mapping. F1 establishes data structures only; no measured-data studies, calibration or generic
physical validation service. See [verification strategy](verification.md) and [roadmap](roadmap.md).

## 5. Units, model projection and validation

Use the upstream quantity/dimension registry/public helpers where available as authority; no
duplicated engineering constants or general physical equation code. Convert supported display
units to canonical SI or explicitly declared engine units/dimensionless values at adapter boundary.
For F1 implement a limited documented conversion set via upstream API or typed unit conversion
port and fixtures; include affine temperature conversions only if supported with distinct absolute
and difference quantities. Reject unknown/incompatible units, nonfinite values, overflow and
unsupported conversions; preserve original display units/assumptions outside engine payload.

Validation stages: parse/schema/version → domain references and topology → units/dimensions →
manifest capability and param/schema checks → applicable envelope/solver-purpose diagnostics →
prepared request. Distinguish fatal errors from documented warnings; never silently clamp or
supply missing physical assumptions. Respect upstream engine rules for allowed ranges, envelope
and declared defaults; preserve diagnostics and report unsupported checks rather than claiming
validation. Domain topology semantics live in a domain validator port; no universal graph solver.

## 6. Registry and adapter boundary

Register immutable engine descriptors explicitly (no remote discovery, no arbitrary code loading).
Select an exact engine ID/version/contract and declared capability; reject duplicate registrations,
missing versions, unsupported contract/capability and fixture selection for production intents.
Never silently substitute or automatically upgrade an engine. Treat manifest capabilities as declared,
not automatically integration-verified, numerically verified or physically validated. Preserve
limitations and scope-specific evidence references. 
An adapter exposes describe/prepare, result mapping and fixture execution boundary; actual engine
driver orchestration is F2. Prepare performs a validated deterministic domain-to-engine projection
and records element ID ↔ native index mapping, exact resolved settings, and validation evidence.
Keep mapping scoped to the revision and result declaration; reject duplicate/missing ID, wrong
length or key/quantity and stale revision. Copy returned Float64 values to avoid aliasing; do not
substitute display snapshots. Retain signed zero/native nonfinite semantics where documented;
copy native diagnostics without suppressing errors or conflating solver completion with usability.

Test two synthetic domains: a structured network fixture with junction/edge arrays and per-element
results, and a non-network/parameter-only fixture (scalar or grid metadata). Use fixed synthetic
outputs, not fabricated solver claims, mock labels and predictable refusal/nonconvergence outcomes.
Fixture harness exercises request immutability and adapter mapping, not physics, runtime replay or
production execution. Prepare the interfaces for F2 without implementing a job scheduler.

## 7. Steps and deliverables

| Step | Deliverable | Exit evidence |
| --- | --- | --- |
| F1.0 | Dependency/contract compatibility inventory, approved schema/tool choices and work plan | Exact pins/licensing/release evidence; fixture provenance; decision record |
| F1.1 | Private pnpm workspace, strict TypeScript/ESM, test and CI infrastructure | Frozen install, build, typecheck, lint, formatting, boundary and foundation checks pass from clean checkout |
| F1.2 | Versioned contracts and runtime schemas; immutable revision utilities | Valid/invalid schema fixtures, schema version refusal, roundtrip, mutation isolation, stable IDs |
| F1.3 | Validation and unit/domain projection services | Negative tests for dimensional mismatch, missing inputs, duplicate/dangling IDs, invalid topology, unsupported schema and envelope violations |
| F1.4 | Manifest-driven registry and adapter boundary with two fixture domains | Contract/capability mismatch refusal, mock provenance, deterministic preparation, precise mapping, diagnostic preservation, production fixture refusal |
| F1.5 | Conformance harness, requirements traceability and review | Tests and CI record; implementation findings and future priorities separate; owner accepts F1 before F2 |

Each work item is a reviewable branch/PR. If implementation exposes a new decision or scope
change, record a proposed ADR; stop that work pending owner judgment. F1.0 is a go/no-go
for tool choices and upstream capability baseline, not a commitment to unreleased functionality.

## 8. Acceptance matrix (F1 gate)

| ID | Criterion | Requirement IDs | Measurable test/evidence |
| --- | --- | --- | --- |
| AC-01 | Reproducible toolchain | ARCH-01 | Clean checkout frozen install; `pnpm verify` runs lint, format, strict typecheck, boundary check, unit tests, foundation smoke, build. CI same commands. |
| AC-02 | Dependency separation | ARCH-01 | Negative boundary test rejects forbidden reverse/cross-package/host imports; no cycles or production solver code. |
| AC-03 | Contract integrity | MOD-01, PROV-01 | Each record has valid/invalid examples; roundtrip retains values, unknown schema version refused, migration policy tested. No replay claim. |
| AC-04 | Model identity and immutability | MOD-01, RUN-01 | Stable IDs across name/order changes; deletion/reassignment rules; editing source objects cannot alter prepared requests or revisions. |
| AC-05 | Domain and units | MOD-01, VAL-01 | Two structurally different domain fixtures; topology/reference negative tests; conversion with explicit tolerance; reject incompatible/unknown units and nonfinite inputs unless permitted. |
| AC-06 | Registry | ENG-01, ENG-02 | Exact version and capability acceptance/refusal, duplicate refusal, fixture cannot be presented as production, provenance and native gap workflow. |
| AC-07 | Adapter correctness | RES-01, RUN-01 | Two structurally different fixtures; deterministic preparation; reordered/renamed elements map by stable ID, wrong result length/declaration rejected, precision and signed zero retained where applicable. |
| AC-08 | Diagnostic handling | VAL-02 | Warnings and errors distinguishable; nonconvergence cannot be marked usable; no silent clamp/default/coercion. |
| AC-09 | Evidence management | VAL-03, PROV-01, ENG-01 | Valid/incomplete/absent/mismatched evidence fixtures, separate numerical vs physical and engine vs app scope; retain evidence links and limitations; no blanket validation claim. |
| AC-10 | Documentation and governance | All F1 scope | Tests trace to requirement IDs; limitations documented; applicable CI passes; implementation findings separate from future priorities; owner explicitly accepts F1. |

Actual engine compatibility, RUN-02 full lifecycle, native replay and production result usability
require F2. No numerical or physical validation claim from fixtures or software tests.

## 9. Review decisions and approval gate

All seven decisions are accepted, six as recommended and F1-D5 with the approved physical validation
addition. See the [decision record](review/f1-plan-decisions.md) for the individual owner responses.

The recorded formal plan approval authorizes only the F1 scope and staged work. F1.0 tool and released package
choices still require owner sign-off; routine implementation proceeds within the approved plan.
New architecture/scope decisions require explicit owner approval. No F1.1 implementation before F1.0
sign-off; no F2 implementation before formal F1 acceptance.
