# F2.3 · Worker lifecycle and resource controls

This increment runs the [accepted T1 case](f2-2-thermal.md) through the
[F2.1 execution port](f2-1-contracts.md). It covers the worker portion of F2-AC04
and exercises F2-AC01, F2-AC03 and F2-AC05. The owner [accepted F2.3](review/f2-plan-decisions.md) on 2027-01-01.

## Host integration

Bundle `@platform/browser/worker` as a dedicated, same-origin worker script. The
host imports only `@platform/browser`. In a secure context, supply a trusted
worker factory and a decision function that presents the immutable revision,
resolved request, build, resource limits and warnings for explicit approval.
Return a nonempty approval reference or null to decline.

```ts
const executor = createExecutor(() => new Worker("/worker.js"), review)
const ticket = await executor.approve(revision, requestId, attemptId)
const output = await executor.start(ticket, appendEvent)
```

A short-lived preparation worker resolves the model without stepping. The host
binds a one-use ticket to its frozen preview by object identity. Serialized,
copied, modified and previously consumed tickets fail before dispatch. Only
the intent and approval reference go to the execution worker. The host owns
the trust boundary. Use a fixed worker URL and never load code from a bundle.

Use one executor per host. A second start while busy fails without consuming
that ticket. A retry requires fresh approval and a new attempt ID. Supply the
previous ID as the fourth argument to approve. The used-ID set is local to
the executor. Cross-session uniqueness and durable storage belong to F2.4.

## Event and failure semantics

- Await acknowledgement of the queued event before creating the execution
  worker. The host can create its pending record here. The 30 s deadline starts
  at dispatch. The host measures elapsed time separately from simulation time.
- Each ten-step frame waits for acknowledgement. The host drops unrelated,
  duplicate, premature and late messages. It checks the ordered frames against
  the result and native record before accepting completion at step 100.
- Call `executor.cancel(attemptId)` from the host, including inside an event
  callback. The first accepted terminal transition wins. A worker can acknowledge
  cancellation at a chunk boundary. The host forces termination after one second
  without acknowledgement. Await the original start promise for cleanup.
- Timeout, malformed output, blocking diagnostics and crashes yield an unusable
  record without a result. The trace retains reported frames and marks incomplete
  attempts. Successful runs also retain the original native JSON. Read artifacts
  by ID through output.bytes. Descriptors contain byte counts and SHA-256 digests.
  The 16 MiB limit here applies to artifact bytes. Portable bundle limits follow
  with storage and interchange.
- An event sink must settle its promises. Write failures reject start and end the
  worker. The caller owns recovery if its sink cannot record a terminal event.
  Browser timers depend on host scheduling and do not provide real-time guarantees.

## Verification and limits

Follow the [workspace checks](../README.md#workspace-checks). Set CHROMIUM_PATH
to use an existing executable instead of the browser installation step.
After building, run `pnpm browser` for Chromium alone. The review branch pins
the [assessed](f2-0-assessment.md) esbuild 0.28.2 (MIT) and Playwright 1.66.1
(Apache-2.0) as development tools. CI installs the Playwright headless shell.
Local testing used Chromium 158.0.8127.0 from @sparticuz/chromium 158.0.1.
No browser binary is distributed. The audit still reports three moderate findings
in existing tooling dependencies and none high or critical.

[Controlled-clock tests](../tests/worker.test.mjs) cover busy refusal, grant
reuse, retry linkage, cancellation races, deadline expiry, stale messages, invalid
progress, native errors and failed event writes. [Chromium tests](../tests/integration/browser.mjs)
use a routed HTTPS origin with self-only scripts and workers. They compare all
ten frames with a separate browser driver, excluding stepMs, validate the bundle,
cancel at step 30, crash a worker, block one through the grace period and alter a
result before delivery. The browser suite has a 90 s watchdog.

The accepted pair case emits scalar results and has no iterative nonconvergence
path. No durable restart, replay after import, other browser coverage or physical
validation is claimed.
