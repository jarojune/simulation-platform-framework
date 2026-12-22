# Verification and validation strategy

Status: accepted in F0 review; physical validation infrastructure addition accepted in F1-D5. Distinguish platform software correctness, engine numerical verification,
and physical validation. Neither a passing platform test nor agreement with another solver
establishes accuracy against measurements or design fitness.

## Verification ownership

The engine repository verifies governing equations, numerical methods, conservation, convergence and
reference agreement. The framework verifies software contracts, integration, mapping, run provenance
and workflow correctness. The engine repository can establish engine-level physical model validation
against measured data under defined conditions. Applications validate domain assumptions, actual model
and intended use with suitable measured data. None inherits verification from another layer.

### Reusable physical validation infrastructure

The framework will progressively support measured dataset import, validation study configuration,
comparison metrics/residuals, measurement uncertainty, acceptance criteria, discrepancy visualization
and traceable validation reports. It manages evidence and provides comparison infrastructure, but
appropriate engineering use and interpretation remain with the engine/application owners. Registry
references are scope-specific (engine/version, phenomenon, source, conditions/range, uncertainty,
criteria, results and limitations); absent evidence means not established. F1 implements references
only, F2 provenance, F3 basic comparisons, F4 reusable validation studies and F5+ advanced validation.
See the [roadmap](roadmap.md).

| Level | What to test | Evidence |
| --- | --- | --- |
| Foundation | Repository layout and working local documentation links | Dependency-free smoke test |
| Unit / contract | Schema versions; units; stable IDs; lossless conversion; invalid inputs; state transitions | Deterministic fixtures, typecheck, negative tests |
| Adapter integration | Actual pinned engine manifest/runtime; full precision arrays; ordering; diagnostics; replay | Upstream reference cases with independent expected values where available |
| Numerical regression | Conservation and local residuals, solver convergence, reversed and near-zero values, scale-aware tolerances | Engine evidence and documented reference cases; no tolerance weakening |
| Workflow | Edit → validate → run → persist → visualize → report | Browser/workflow tests with traceable run data |
| Physical validation | Measured laboratory or field cases under documented assumptions and uncertainty | Separate validation report; not claimed absent evidence |
| Performance / security | Measured resource limits; data protection and execution integrity | Workload tests and security review |
| AI | Schema adherence, tool authorization, approval, missing inputs, unsupported claims, prompt injection | Repeatable evaluation dataset and failure cases |

### Evidence policy

- Record engine package/version, manifest/envelope, reference source and verification record.
- Distinguish permitted input ranges, conservation-verified conditions, accuracy-verified conditions
  and physically validated conditions. Require documented physical validation for real-world predictive
  accuracy claims; record the applicable scope, assumptions and measurement uncertainty.
- Surface local and global diagnostics where declared, including nonconvergence; never hide
  warnings or silently coerce an invalid model.
- Use absolute plus scale-aware relative criteria near zero; document units and sources of
  tolerances. Do not change thresholds solely to pass.
- Preserve distinctions among analytical references, software-to-software comparisons,
  modified benchmarks, and measured physical data.
- Regressions should cover negative cases and model mapping, not only snapshots. Record failed
  seeds, versions, runtime and environment for replay. Do not claim replay across untested hosts.
- For public-facing engineering reports, include scope, assumptions and limitations, and require
  qualified review for consequential decisions.

### Continuous integration

F0 performs the foundation smoke test locally and in CI when workflow permissions permit.
F1 adds build, strict typecheck, lint, formatting, dependency checks and unit tests; F2 adds real
adapter integration with pinned released versions; F3 adds browser workflow checks. PRs should
record commands, results, omitted checks and why. Establish traceable criteria before implementation;
require applicable automated verification to pass before merge. Introduce performance/security and AI
checks as capabilities arise. A passing smoke check is not a release gate for simulation behavior.

## F1.1 workspace evidence (ARCH-01, AC-01 and AC-02)

Use the [root commands](../README.md#workspace-checks) in a clean checkout. The workspace test
builds a temporary invalid dependency graph and checks for reverse imports, source access across
packages, Node imports and cycles. The public entry test also checks rejection of a deep import.

### F1.0 follow-up checks on 2026-12-21

- A disposable Chromium 158.0.8127.0 smoke test loaded a bundled standalone Ajv 8.20.0
  validator under `default-src 'none'; script-src 'self'`. It accepted a numeric value,
  rejected a numeric string without coercion and rejected an extra property. A dynamic
  Function control was blocked. Coverage is limited to one browser and one synthetic schema.
- `pnpm licenses list --json` reported MIT, Apache-2.0, ISC, BSD-2-Clause, BSD-3-Clause
  and BlueOak-1.0.0 in the installed toolchain. This metadata screen does not establish
  distribution compliance for future packages.
- The initial `pnpm audit` flagged two moderate advisories on ESLint's minimatch 10.2.6
  ([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and
  [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4)).
  A scoped override selects 11.0.21 for ESLint 10.0.2. This crosses a major version
  boundary. Retest lint and review the override when changing ESLint.
  The repeat audit reported zero advisories for the workspace lockfile.
  Run a fresh audit when adding runtime dependencies.
