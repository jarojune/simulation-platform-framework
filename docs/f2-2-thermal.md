# F2.2 · Thermal Network T1

This review branch exercises the [proposed case](phase-f2-plan.md) with Node 24.24.0
and pnpm 10.28.0. It pins @simengr/kernel 0.4.1, @simengr/runtime 0.2.1 and
@simengr/thermal-network 0.2.1. All three carry the MIT license, copyright 2026
Simulation Engine Repository contributors. Preserve their LICENSE files when bundling.
The lockfile records package integrity. The adapter checks the SHA-256 of the UTF-8
JSON.stringify output of the pinned manifest and maps native contract "2" to platform 2.

## Reproduction

Run the following from a clean checkout.

```sh
pnpm install --frozen-lockfile --ignore-scripts --strict-peer-dependencies
pnpm verify
node --test tests/thermal.test.mjs
```

[The direct harness](../tests/integration/direct.mjs) imports only upstream packages.
[The captured baseline](../tests/integration/t1.json) contains the direct record formatted
for review. The test compares original serialized driver records before parsing and
compares each full frame separately. Strict equality includes signed zero. Only stepMs
is excluded from frame equality and both timings remain available in memory.

## Adapter contract

[prepareThermalPair](../packages/native/src/index.ts) takes a thermal-pair v1 revision
with bodies A, B and C. Its payload has eight explicit scalar fields and a matching
unit map. Layout 0 uses unit 1. TA, TB and TC start at 360, 280 and 300 K. CA, CB
and CC each use 4184 J/K and G uses 10 W/K. Keep the inactive C parameters.
Preparation reports the absence of a verified operating-envelope check.
The caller must present preparation warnings before approving a run.

runThermalPair takes a resolved ExecutionIntent and trusted ApprovalPort. It checks
the build, parameters, policy and exact intent returned by the host before constructing
a fresh driver. Only seed 1 and ten fixed chunks of ten steps are supported. Actions,
model overrides, extra conditions and settings are refused. Effective parameters are
checked before stepping and on every frame. Output retains frame diagnostics, measured
fields, sequence, inputs, timestep, ledger, actual time and the original serialized
simengr-run/1 record. Error diagnostics stop stepping and withhold the result.
The 16 quantity-backed series use kernel SI units. The energy residual uses J.
Layout and thermometer position are dimensionless codes.

## Observations and limits

At step 100 the elapsed simulation time was 1.6736000000000022 s. TA reached
359.68127659348244 K and TB reached 280.31872340651756 K. TC stayed at 300 K.
All 19 observables matched the driver across ten frames. Sampled absolute dU peaked
at 0 J against the upstream rounding bound of 0.0001 J. No diagnostics were emitted.
Native replay matched 11 checkpoints including step zero. Changing TA at step 50
produced a mismatch at that step and key. Reordering editor metadata left the record
unchanged. Raising initial TA to 370 K changed the trace and retained driver agreement.

This supports same-host integration only. Physical validation remains unestablished.
The harness trusts the host and runs synchronously after approval. Worker isolation,
grant lifecycle, timeouts and cancellation belong to F2.3. Durable storage and replay
after import belong to F2.4 and F2.5. No browser or exact endpoint claim is made.

The workspace audit reported three moderate findings in existing minimatch and
@isaacs/nonrecursive-glob-match tooling dependencies (GHSA-p9q2-3w37-w9wr and
GHSA-69rp-mmxg-f33g). Review tooling updates separately. No high or critical findings
were reported.
