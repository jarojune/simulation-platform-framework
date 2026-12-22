# F1.0 — Dependency and compatibility assessment

**Status** — Owner accepted the F1.0 assessment on 2026-12-21.
**Date:** 2026-12-21 | **Plan:** [F1 revision 0.3](phase-f1-plan.md)

## 1. Upstream baseline

Source snapshot: [simulation-engine-repository at b7897463acdaf38ade2a0f85f11d79f47050388d](https://github.com/jarojune/simulation-engine-repository/tree/b7897463acdaf38ade2a0f85f11d79f47050388d).
The source [README](https://github.com/jarojune/simulation-engine-repository/blob/b7897463acdaf38ade2a0f85f11d79f47050388d/README.md),
[ADR 0027](https://github.com/jarojune/simulation-engine-repository/blob/b7897463acdaf38ade2a0f85f11d79f47050388d/docs/adr/0027-model-input-and-results.md),
[ADR 0028](https://github.com/jarojune/simulation-engine-repository/blob/b7897463acdaf38ade2a0f85f11d79f47050388d/docs/adr/0028-solver-ledger-class.md)
and [protocol](https://github.com/jarojune/simulation-engine-repository/blob/b7897463acdaf38ade2a0f85f11d79f47050388d/docs/protocol.md)
are documentary evidence, not proof of release. Code is MIT; upstream written documentation/model cards are CC BY 4.0; preserve license and attribution, do not copy solver source.

Registry inspection (npm, @simengr scope; direct published metadata, not source package.json):

| Package | Published version | License | Relevant compatibility |
| --- | --- | --- | --- |
| kernel | 0.3.0 | MIT | public ESM unit/dimension and manifest utilities; no validateJson/prepareModel/resultLengths exports in this release |
| runtime | 0.1.0 | MIT | kernel >=0.2 <1; released driver/host/worker API |
| equations | 0.1.1 | MIT | released; not needed in F1 |
| verify | 0.3.0 | MIT | Vitest >=5 <6 peer; defer until needed |
| heat-grid, thermal-network | 0.1.2 each | MIT | kernel >=0.2 <1 |
| particle-lab, piston-lab, quanta-exchange, monte-carlo | 0.1.2 each | MIT | kernel >=0.3 <1; equations >=0.1.1 <1 |
| protocol, pipe-network, driveline, vibration-lab | not accessible in public registry (E404) | not adopted | upstream source/private or unreleased; not eligible for released integration |

Registry evidence: [kernel](https://registry.npmjs.org/@simengr%2fkernel/0.3.0), [runtime](https://registry.npmjs.org/@simengr%2fruntime/0.1.0), [thermal-network](https://registry.npmjs.org/@simengr%2fthermal-network/0.1.2).
The installed kernel, runtime and thermal-network packages contain ESM JavaScript and declarations under dist and verification materials. Their release identity is separate from the documentary source snapshot. The installed thermal-network file verification/verification.json specifies engine thermal-network 0.1.2, schema 2, source commit ba98a488cc9e065bb8ffd1c58f52070d7410202c. It includes conformance and claim records, including skipped checks. Preserve this qualification; these are upstream verification records, not independent measured physical validation or framework integration evidence.

| Contract capability | F1 treatment |
| --- | --- |
| Scalar params/inputs; declared snapshots/observables; public units | Released surface can inform fixture and contract design. A display snapshot is not a full-precision result. |
| Structured model input, ordered element results, solver ledgers/nonconvergence | Documentary source only; explicitly labeled synthetic fixture, pinned source SHA, unreleased status. |
| Run records/replay, sweep and protocol | Documentation only; no execution, replay or protocol implementation in F1. |
| Physical validation | Scope-specific evidence references as approved in F1-D5. No unsupported inference from conformance or numerical agreement; absent evidence marked not established or not applicable. |

Recommend preliminary F2 comparator thermal-network 0.1.2 with runtime 0.1.0 and kernel 0.3.0, subject to release/evidence recheck and explicit F2 execution assessment. No real engine runs performed in this assessment. No external simulation sources proposed: native-engine-first remains binding.

## 2. Accepted tool selection for F1

| Tool | Accepted pin | License | Purpose |
| --- | --- | --- | --- |
| Node | 24.24.0 | MIT (with bundled notices) | Node 24 baseline, native test runner |
| pnpm | 10.28.0 | MIT | Workspace, upstream-aligned lockfile |
| TypeScript | 6.0.3 | Apache-2.0 | Strict ESM compiler and declarations |
| ESLint | 10.0.2 | MIT | Lint |
| @eslint/js | 10.0.1 | MIT | lint presets |
| typescript-eslint | 8.75.0 | MIT | TypeScript-aware rules |
| Prettier | 3.10.2 | MIT | formatting |
| dependency-cruiser | 18.9.1 | MIT | import boundary checks |
| @types/node | 24.19.5 | MIT | tooling/tests only |
| Ajv | 8.20.0 | MIT | JSON Schema 2020-12 validation |
| @simengr/kernel | 0.3.0 | MIT | public unit helpers; test/integration-side use through typed conversion port |

All package pins were checked against the registry. Candidate typescript-eslint peers admit ESLint 10 and TS 6.0 (<6.1). Prefer Node built-in test runner on compiled JS; Vitest 5.1.2 available but not proposed for F1 unless needed. No production runtime or solver dependency in F1. Keep the core unit-conversion boundary portable; demonstrate upstream conversions via fixture-side adapter rather than embedding a duplicate unit system. A direct portable kernel dependency, if later necessary, requires review of the dependency boundary. 

**Schema choice:** use Ajv 2020 for platform-managed schemas, strict mode and no coercion, defaults or additional-property removal; compile only trusted registered local schemas, no remote resolver or external schema fetch. Do not replace future engine-owned validation. Compile errors or unsupported keywords are not validation success. Bound untrusted data separately. Ajv dynamic compilation raises browser CSP considerations: assess browser compatibility and whether standalone precompiled platform validators are appropriate before production adoption. See [Ajv options](https://ajv.js.org/options.html) and [standalone validation](https://ajv.js.org/standalone.html).

## 3. Disposable compatibility checks

Isolated scratch test only: no production files or lockfiles added to the framework. Exact candidate tool/runtime packages installed using pnpm 10.28.0 with strict peer dependencies and lifecycle scripts disabled; frozen-lockfile reinstall succeeded. 139 packages installed; direct licenses reviewed from registry, not a complete transitive license audit.

| Check | Result |
| --- | --- |
| Node 24.24.0, pnpm 10.28.0, tsc 6.0.3, eslint 10.0.2, prettier 3.10.2, depcruise 18.9.1 version commands | PASS |
| Import installed kernel/runtime/thermal-network in Node ESM | PASS |
| Kernel convert(1, 'km', 'm') = 1000; incompatible units and unknown units rejected | PASS |
| Absolute conversion convert(0, '°C', 'K') = 273.15 | PASS (temperature differences not yet tested; do not generalize) |
| Ajv 2020 accepts valid input, rejects string numeric/extra fields without changing input | PASS |
| Ajv rejects unknown schema keyword in strict mode and unresolved remote ref without loading | PASS |
| Published thermal verification artifact path and release metadata | confirmed |

Not run: browser/CSP smoke, complete TS build/lint/import-rule integration, independent engine verification, full transitive license/security screening. These limitations must remain visible. No physics validation claim. The approved F1 plan does not authorize premature implementation.

## 4. Decision record and follow-up

On 2026-12-21 the owner accepted the [assessment as reviewed](https://github.com/jarojune/simulation-platform-framework/blob/4b615eca484f2ce42e6c5de7c155cc1a4b42777f/docs/f1-0-assessment.md).

> I accept F1.0 assessment

This records sign-off on the tool versions, schema strategy and typed unit conversion port in section 2. The framework has yet to adopt the pins. The F2 engine selection remains provisional.

### Outstanding verification

- Test browser compatibility under a restrictive Content Security Policy and document how validators are compiled.
- Exercise the integrated TypeScript build, lint and import rules.
- Screen transitive dependencies for license and security issues.

Acceptance leaves these checks open. Record their results separately and flag any changes needed to the accepted choices. F1.1 is the next planned step under the [approved plan](phase-f1-plan.md).
