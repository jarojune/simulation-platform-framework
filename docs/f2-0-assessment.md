# F2.0 — Release and browser compatibility

**2027-01-01 · Candidate baseline for review.** The owner directed F2 to begin. This
assessment leaves the [decision register](review/f2-plan-decisions.md) open. The
workspace lockfile and runtime packages are unchanged. The probe exercises published
packages directly, outside the platform adapter.

## Recommendation

Retain [T1](phase-f2-plan.md) as the smallest repeatable integration case, update the
three package versions together and require native replay. Use the newly available
water package as a separate follow-up candidate. A water case would additionally
exercise structured topology, ordered arrays and solver outcomes. It needs its own
inputs, constraints, native evidence and acceptance checks.

| Candidate | Inspected release | Observed role |
| --- | --- | --- |
| @simengr/kernel | 0.4.1, MIT | Satisfies both current peer ranges (>=0.4.0 and <1.0.0). F1's 0.3.0 falls outside those ranges. |
| @simengr/runtime | 0.2.1, MIT | Public driver recording, parsing and replay of simengr-run/1. No driver cover method observed. |
| @simengr/thermal-network | 0.2.1, MIT | Contract 2 pair preset. Published verification/verification.json names commit 428ff2da439e06d26aa60e339d415e3aa52e4204. |
| esbuild | 0.28.2, MIT | Generated a self-contained browser worker. |
| Playwright | 1.66.1, Apache-2.0 | Launched a local Chromium 158.0.8127.0 binary for the probe. |

A disposable copy of the F1 workspace passed all 44 tests with only the direct kernel pin advanced to 0.4.1 and the lockfile regenerated. This does not change the committed F1 pin.

The direct packages installed with strict peers and lifecycle scripts disabled.
All five integrity values in the isolated npm lock matched the registry metadata.
The candidate lock returned zero advisories in npm audit on the assessment date.
The separate local browser binary came from @sparticuz/chromium 158.0.1 because
the system launcher lacked its executable. Browser distribution and CI provisioning
still need review. No binary or isolated installation is committed.

The published thermal verification report skips four checks concerning example
models, model-sized result arrays and live inputs. T1 provides no evidence for these
features. The previous 0.3.0 / 0.1.0 / 0.1.2 set still runs the pair but its driver
lacks record(). Public package metadata now also lists
[@simengr/pipe-network 0.1.1](https://registry.npmjs.org/@simengr%2fpipe-network/0.1.1)
and [@simengr/protocol 0.1.1](https://registry.npmjs.org/@simengr%2fprotocol/0.1.1).
Both imported successfully in a separate Node probe with kernel 0.4.1 and equations 0.2.1. The pipe manifest declares modelInput and results. No hydraulic simulation was run. Neither package is required for T1.

## Observations and implications

- The native manifest and record use the string `"2"`. The platform descriptor uses
  integer `2`. An initial strict numeric check exposed this difference. At the adapter
  boundary whitelist the exact string, preserve the original record and map only that
  known value to the platform number. Reject missing, padded or unknown versions.
- The [direct case](../assessments/f2-0/case.mjs) uses seed 1, all eight explicit
  parameters, ten batches of ten ticks and no snapshots. Effective parameters matched.
  Simulated time reached 1.6736000000000022 s. The ten frames matched checkpoints
  10–100. Native replay compared eleven checkpoints, including step zero.
- Altering TA at step 50 in a separate copy produced a mismatch at that step and
  field. Re-execution from inputs alone is no longer needed as a substitute for replay.
  Keep independent direct-versus-adapter checks and reject unsupported exact endpoints.
- The [browser probe](../assessments/f2-0/probe.mjs) compared Node repeats with a
  Chromium worker using a routed HTTPS origin and restrictive, self-only script and
  worker policies. The native record, selected fields (step, observables and diagnostics)
  and replay count matched. Wall-clock timing was excluded. This single-host
  observation does not establish a general cross-browser guarantee.
- IndexedDB retained the original serialized record and a 16 MiB test allocation
  across database close and page reload. This tests storage headroom only. It does
  not establish a minimum browser quota, profile restart, recovery or interchange.

## Reproduce in a disposable directory

Copy both linked .mjs files to an empty directory outside the workspace. Use Node
24.24.0, an isolated browser profile and the following commands. Provide CHROMIUM_PATH
for an existing Chromium binary or install the matching Playwright browser first.

```sh
npm init -y
npm install --save-exact --strict-peer-deps --ignore-scripts @simengr/kernel@0.4.1 @simengr/runtime@0.2.1 @simengr/thermal-network@0.2.1 esbuild@0.28.2 playwright@1.66.1
npm audit
node probe.mjs
```

## Remaining work

Confirm the case, version set, native replay requirement and tooling. Measure browser
CI cost and availability on the chosen runner before adopting the workflow. Bounded
worker cancellation, durable restart, archive limits, native artifact storage and
replay after import are later acceptance tests. No physics accuracy or measured
validation claim follows from this probe.
