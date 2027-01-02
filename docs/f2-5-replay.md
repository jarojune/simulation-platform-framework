# F2.5 · Native replay and reproducibility

This increment exercises F2-AC08 on the [T1 thermal pair](f2-2-thermal.md).
Scope is the original package versions, fixed steps and a controlled Chromium
host. The owner [accepted F2.5](review/f2-plan-decisions.md) on 2027-01-01.

## Replay an imported attempt

After [import](f2-4-storage.md), use the destination store and the
[executor](f2-3-worker.md) configured with a trusted review callback.

```ts
const ticket = await executor.approveReplay(store, sourceId, newRequestId, newAttemptId)
const child = await store.run(executor, ticket)
const evidence = child.record.environment.replay
```

The review callback receives a frozen preview. Present its replay field to the
reviewer alongside the model, parameters, warnings, versions and limits. It names
the source attempt and SHA-256 digests of the archive, native record and trace.
Approval covers an independent ten-chunk execution and a native replay from
initialization. Declining creates no attempt. A historical approval reference
confers no permission. Ordinary retries remain distinct from replay.

The executor revalidates the archive, requires a usable completed source, and
prepares the revision with the installed adapter. It checks the original descriptor,
manifest digest, package identities, contract, policy, inputs and bounds before
requesting authorization. The request and attempt IDs must be fresh. The store
rechecks the parent archive digest before dispatch. A changed parent, incompatible
build, custom start, unsupported format, exact endpoint or unknown policy cannot
produce a successful original-version replay. A separately approved compatibility
run with a different runtime falls outside this implementation.

## Evidence and failures

The single-use ticket starts a new worker under the existing deadline and
cancellation rules. After collecting the ten acknowledged frames, the worker
passes the original serialized simengr-run/1 record through the public upstream
parser and replay API. The native pass is synchronous and bounded to 100 T1
steps. It cannot accept actions, restored state or a model override. The upstream
replayer's generated record must also agree with the fresh driver record.

Read the stored comparison under `record.environment.replay.comparison`.

- A match requires all 11 native checkpoints, including initialization, plus
  all ten independent post-step frames. Full deterministic fields, measured
  values, inputs, diagnostics, series declarations and timestep metadata are
  checked. Only stepMs is removed from frame equality. Elapsed time and attempt
  identifiers remain provenance. Signed zero is significant.
- On mismatch, first identifies the checkpoint index, step, field, expected
  source value and actual reproduced value. Index 0 denotes initialization or
  run metadata. Index 5 denotes step 50. The native count includes the first
  differing checkpoint. The frame pass continues across all ten samples.
- A mismatch leaves a failed child with its trace, available native record
  and comparison. It exposes no usable result. A missing native response,
  timeout or interruption can leave comparison null. Check the terminal
  state as well as the comparison. The parent remains byte-identical.
- sameUserAgent records a browser string comparison only. A matching string
  cannot establish equivalent hardware or execution environments. Report
  observations from different hosts separately. Imported records remain
  untrusted. This check establishes reproducibility under the tested conditions
  and conveys no physical validation.

## Verification

Run the [workspace checks](../README.md#workspace-checks). The
[Chromium suite](../tests/integration/storage.mjs) uses two persistent profiles
and reopens the recipient after replay. It also recomputes archive and artifact
checksums after deliberately changing TA at step 50 or adding a diagnostic at
step 40. The latter leaves native observables unchanged and tests the independent
frame comparison. Removing the native report tests refusal of a rerun alone.
[Node tests](../tests/thermal.test.mjs) exercise signed zero, field reporting,
wrong versions, unsupported record formats, changed inputs and step schedules.
