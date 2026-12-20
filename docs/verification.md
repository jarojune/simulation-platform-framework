# Verification and validation strategy

Status: proposed for F0. Distinguish platform software correctness, engine numerical verification,
and physical validation. Neither a passing platform test nor agreement with another solver
establishes accuracy against measurements or design fitness.

| Level | What to test | Evidence |
| --- | --- | --- |
| Foundation | Repository layout and working local documentation links | Dependency-free smoke test |
| Unit / contract | Schema versions; units; stable IDs; lossless conversion; invalid inputs; state transitions | Deterministic fixtures, typecheck, negative tests |
| Adapter integration | Actual pinned engine manifest/runtime; full precision arrays; ordering; diagnostics; replay | Upstream reference cases with independent expected values where available |
| Numerical regression | Conservation and local residuals, solver convergence, reversed and near-zero values, scale-aware tolerances | Engine evidence and documented reference cases; no tolerance weakening |
| Workflow | Edit → validate → run → persist → visualize → report | Browser/workflow tests with traceable run data |
| Physical validation | Measured laboratory or field cases under documented assumptions and uncertainty | Separate validation report; not claimed absent evidence |
| AI | Schema adherence, tool authorization, approval, missing inputs, unsupported claims, prompt injection | Repeatable evaluation dataset and failure cases |

### Evidence policy

- Record engine package/version, manifest/envelope, reference source and verification record.
- Distinguish permitted input ranges from conservation-verified and accuracy-verified conditions.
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
record commands, results, omitted checks and why. A passing smoke check is not a release gate
for simulation behavior.
