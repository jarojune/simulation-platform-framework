# F2 implementation plan — execution, storage and replay

**Revision 0.2 · F2.6 closeout review · 2027-01-01**

[Accepted F1 baseline](https://github.com/jarojune/simulation-platform-framework/commit/ba4fb47f8b0df06c4409d637fdbe1555b718cc42) · [Findings](review/f1-findings.md) · [Priorities](review/f1-future-priorities.md) · [Decision register](review/f2-plan-decisions.md)

## 1. Exit demonstration

Run one explicitly approved, bounded model with a published native engine in a browser
worker. Inspect the outcome, diagnostics and full-precision observables. Close and reopen
the host, export the run, import it into a fresh store and reproduce it with the pinned
packages. Deliberately cancel a second run, force a timeout and interrupt a write. Show
exactly what survived each failure and why the platform withheld any unusable results.

This extends [ADR 0003](adr/0003-platform-contracts-execution-evidence-ai.md) and the
[roadmap](roadmap.md). F1 contracts and fixtures remain regression tests. F2 adds real
integration evidence. Scope excludes application UI, water workflow acceptance, distributed
execution, sweeps, optimization, AI, coupling execution, calibration and measured studies.
No new solver or changes to engine tolerances. See the [closeout findings](review/f2-findings.md) for the implemented baseline and open decisions.

## 2. Reference case and availability (D1–D2)

### F2.0 update · 2027-01-01

See the [release and browser assessment](f2-0-assessment.md). The proposed T1 baseline
is now kernel 0.4.1, runtime 0.2.1 and thermal-network 0.2.1. Require native replay.
Preserve the original string contract identifier and map the known value to platform
contract 2 explicitly. Pipe-network and protocol are also published. Review a water
case separately. The historical probe below documents why the baseline changed.

### Evidence at planning time

On 2026-12-22 an isolated Node 24.24.0 probe used published MIT packages
[@simengr/kernel 0.3.0](https://registry.npmjs.org/@simengr%2fkernel/0.3.0),
[@simengr/runtime 0.1.0](https://registry.npmjs.org/@simengr%2fruntime/0.1.0) and
[@simengr/thermal-network 0.1.2](https://registry.npmjs.org/@simengr%2fthermal-network/0.1.2).
The manifest reported thermal-network, version 0.1.2, contract 2. Public npm lookups for
@simengr/pipe-network and @simengr/protocol returned 404. Recheck availability, public exports,
peer compatibility, integrity, license notices, verification artifacts and known advisories at
F2.0. Pin the exact tested set in a frozen lockfile after approval. No pins change in this PR.

**Proposed case T1** uses the pair preset. Resolve every parameter explicitly and compare
it to the driver readback to catch clamping. Preserve inactive fields for reproducibility.

| Input | Proposed value |
| --- | --- |
| layout, seed | 0 (pair), 1 |
| TA, TB, TC | 360 K, 280 K, 300 K |
| CA, CB, CC | 4,184 J/K each |
| G | 10 W/K |
| Execution | Fresh createDriver, ten calls to tick(10, false), 100 steps total, no actions or live inputs |
| Capture | Every frame, resolved parameters, inputs, seed, step count, timestep, observables, measured fields, diagnostics, sequence and runtime metadata |

The first whole-frame comparison differed in elapsed CPU/wall timing (stepMs). Three fresh
driver runs subsequently matched exactly across ten frames with only stepMs excluded.
Final observed time was 1.6736000000000022 s, TA 359.68127659348244 K and TB
280.31872340651756 K. These are smoke observations from the direct driver. They establish
neither framework compatibility nor physical accuracy. Retain timing in the evidence.
T1 uses a step budget. It does not claim exact endpoint control or thermal equilibrium.

Build an independent test harness around the upstream public driver without importing
the platform adapter. Compare the real adapter to the direct path at each checkpoint.
Assert equal identity, effective inputs, ordered steps and diagnostics. Check all declared
observables and units, monotone time, finite values, unchanged isolated TC and trends for
TA and TB. Preserve upstream ledger definitions and limits. Compare using the same-host
policy in section 6. Treat these as integration and consistency tests. Repeat with reordered
UI metadata and one explicit changed input to detect stale caches. Include a deliberately
invalid range input that must fail before driver creation.

Choose T1 separately from general plan approval. Water remains the first application target.
If pipe-network becomes available, assess it as a separate candidate with provenance,
verification status and bounded case approval. A new release never silently changes T1.
For a genuine capability gap, [record it](engine-candidates.md), assess a native extension
or propose an upstream candidate before evaluating external integration.

## 3. Proposed boundaries and work products (D3)

| Location | Responsibility | Dependency rule |
| --- | --- | --- |
| packages/contracts | Versioned execution intent, job event, artifact and bundle schemas | Plain data, no host or engine imports |
| packages/core | State transitions, resource policy, authorization checks, store and execution interfaces, replay comparison | Contracts only |
| packages/native | Allowlisted real adapter, manifest check, unit and observable mapping, upstream driver | Public pinned packages, core and contracts |
| packages/browser | Dedicated worker, typed message transport, IndexedDB implementation | Host APIs isolated here, load native adapter inside worker |
| tests/integration | Direct driver baseline, deterministic fault injection, browser restart and portable bundle tests | Node and browser tooling stay outside core |

Keep new workspaces private. Extend import checks and negative tests before adding host
code. Use one worker per active job, one active job per local executor and an explicit
busy response. Use an in-memory store and a controlled clock for unit tests. Propose
headless Chromium for the mandatory real worker and IndexedDB test. Verify the browser
runner, bundler, versions, CSP behavior, license and CI cost in F2.0 before adoption.
No remote script discovery, arbitrary import paths or runtime package downloads.
Implementation PRs must preserve the 44 F1 tests and build-time schema validation.

## 4. Execution contract and failure semantics (D4)

1. Prepare a frozen F1 revision and request. Resolve the exact descriptor, runtime,
   adapter build, capability, stepping policy, action sequence and resource limits.
   Reject unsupported inputs, effects of clamping, hidden defaults or a fixture selected
   for production. Compare declared and effective values before advancing.
2. Show the resolved run and warnings to the caller. Require an explicit host approval
   bound to the immutable request, revision, package versions and limits. A changed input
   invalidates approval. Imported records cannot grant execution rights.
3. Create a unique attempt ID separate from request and revision IDs. Persist a pending
   attempt before dispatch. Correlate every worker message with attempt and sequence.
   Reject duplicate launches and stale, out-of-order or post-terminal messages.
4. Use a separate versioned job event stream. Allow queued → running → completed,
   failed or cancelled, plus queued → cancelled or failed. Persist timeout as failed
   with a distinct reason. Preserve native nonconvergence explicitly in RunRecord.
   No silent widening of F1 version 1 enums. Where new fields cannot fit, introduce a
   separate versioned envelope or reviewed schema migration with refusal tests.
5. Report progress after bounded chunks as steps completed, simulated time achieved
   and wall time separately. The first accepted terminal transition wins. A cancellation
   accepted before completion suppresses later success. Cooperatively stop at a chunk
   boundary and terminate an unresponsive worker after the grace period. Never retry
   implicitly. A retry gets a new attempt linked to the original.
6. Record status, usability and durability separately. Blocking diagnostics, failed,
   interrupted, cancelled, timed-out or nonconverged runs withhold usable envelopes.
   Preserve partial evidence with an explicit incomplete marker. Retain native codes,
   severity, element IDs, ledger data and source order. Surface storage errors to the
   caller even if writing the failure record itself fails.

Proposed initial test limits are ten steps per chunk, 100 total steps for T1, 30 s
wall-time deadline from dispatch, 1 s cancellation grace and 16 MiB per uncompressed
bundle. Treat as engineering defaults subject to F2.0 measurements. Use fake clocks
for race tests, a deliberately blocked worker for hard-stop tests and a generous
external CI watchdog. Avoid depending on T1 being slow enough to cancel manually.

## 5. Local storage, provenance and interchange (D5)

Use a replaceable transactional RunStore with create, append progress, finalize once,
read, list, export and import operations. Store immutable project and revision references,
revision lineage and retired IDs, request, approval reference, run attempt and terminal
record, effective inputs, raw native artifacts, results and evidence. Record exact package
identities and integrity, environment, schema and adapter versions, manifest source,
default provenance, seed and available generator state, requested and achieved time,
diagnostics, timestamps and limitations. Explicitly mark unavailable native fields.
Keep measured evidence qualified by engine version, application scope, dataset, conditions,
uncertainty, criteria and limitations. No inherited physical validation claim.

- Commit final metadata and artifacts together in IndexedDB. Detect conflicting writers,
  prevent overwrites and make identical imports idempotent. On reopening, mark abandoned
  active jobs interrupted after checking ownership. Never infer successful completion.
  Preserve revision lineage and prevent reuse of retired IDs after restart. Reject unsupported
  forks explicitly. Verify quota, interrupted transaction, crash and duplicate-ID paths.
- Propose a single versioned, size-bounded UTF-8 JSON bundle with a manifest, typed artifact
  entries, lengths and SHA-256 digests of exact bytes. Use explicit encoding for binary
  payloads and signed zero, and native codecs for tagged special values. Preserve original
  native bytes when available. Do not round-trip Float64 through visualization samples.
  Checksums detect corruption and provide no proof of authorship.
- Bound encoded and decoded sizes, nesting, entry counts and per-artifact bytes before
  allocation. Reject unsafe keys, unknown required versions, conflicting IDs, invalid
  references, malformed tags, duplicate entries and digest mismatches before committing.
  No executable content, remote fetches, embedded credentials or automatic replay.
  Imported evidence is untrusted until checked. Test transactional rollback and export
  into a second empty browser profile. Explain local storage eviction and backup limits.

## 6. Reproduction and upstream compatibility (D6–D7)

The new candidate runtime supports native simengr-run/1 records. For D6, require
recording from initialization, preservation of the original artifact, authorization of a
linked attempt after import, and successful native replay at all eleven checkpoints
(step zero and each tenth step through 100). Match each of the ten post-step frames
independently. Detect deliberate changes to an observable and report the first step
and key. Refuse unsupported formats, wrong engine versions and unavailable replay.
Re-execution alone cannot satisfy this proposed gate.

- **Comparison** — In a pinned host and build, require exact equality of normalized inputs,
  action order, diagnostic content, step counts, observed simulation time and all deterministic
  numerical fields at each of ten checkpoints, including signed zero. Retain stepMs, host
  timestamps and attempt IDs as metadata outside equality. Record the first differing field,
  index, expected and actual value. A mismatch fails this claim. Cross-host comparison is
  reported separately, with no bitwise guarantee. Any proposed tolerance requires prior
  justification and approval. Preserve original and replay attempts without overwriting either.

### Effect of [engine PR #97](https://github.com/jarojune/simulation-engine-repository/pull/97)

The merged designs guide data capture. They did not publish runtime capabilities.

- [ADR 0029](https://github.com/jarojune/simulation-engine-repository/blob/97bf17b8c00bae15f26e9bc815961e40ed2efa3d/docs/adr/0029-steps-of-varying-length.md)
  distinguishes step counts, elapsed-time advance and exact cover. Preserve requested and
  achieved time, engine time unit, runtime and policy. Refuse exact cover when unavailable.
  Test unknown policy and record versions, zero progress and endpoint mismatch. If supported,
  preserve simengr-run/1 and /2 separately, including length events and events/1. Never
  reinterpret one as the other. An unknown policy blocks replay. A runtime version difference
  is disclosed, not by itself an upstream replay refusal. The original-version demonstration
  still requires the original packages. Label any separately approved compatibility run.
- [ADR 0030](https://github.com/jarojune/simulation-engine-repository/blob/97bf17b8c00bae15f26e9bc815961e40ed2efa3d/docs/adr/0030-coupling-engines-in-the-runtime.md)
  uses a shared exchange interval with independent internal steps. Keep extensible references
  for an aggregate record, child records, synchronized times, interface quantities, ledger,
  failure boundary and coupling-specific evidence. Refuse unsupported coupled execution.
  Do not infer coupling verification from two individual engine reports. No scheduler or
  coupled solver enters F2.

## 7. Implementation sequence

| Step | Deliverable | Exit evidence |
| --- | --- | --- |
| F2.0 | Release and browser compatibility assessment | Recheck package artifacts, APIs, peer ranges, licenses, integrity, advisories, CSP, storage limits, runner and T1. Obtain case and tool sign-off. |
| F2.1 | Execution and bundle contracts, ports, package boundaries | Valid and invalid fixtures, migration/refusal tests, import boundary tests, existing F1 suite green. |
| F2.2 | Direct T1 baseline and native adapter | Reproducible direct trace, declared units, all ten checkpoints compared, clamping refusal and evidence captured. |
| F2.3 | Worker lifecycle and resource controls | Browser CI, progress ordering, approval binding, cancellation races, timeout, crash and late-event tests. |
| F2.4 | Persistent store and export/import | Restart, interrupted writes, conflicts, quota, signed zero, corruption, cross-profile roundtrip and rollback tests. |
| F2.5 | Approved reproduction path and comparisons | Fresh linked attempt, original retained, checkpoint diff report, unsupported policy and missing-version refusal. |
| F2.6 | Integrated conformance and owner review | Clean CI, requirement trace, known limitations, separate findings and priorities, owner acceptance. |

Each step gets a reviewable branch and PR. Keep F1 checks in pnpm verify. Add direct and
worker integration suites and require browser CI for applicable steps. No new dependency,
package publication or changes to solver behavior are authorized by this planning PR.

## 8. Acceptance matrix

| Gate | Requirements | Required evidence |
| --- | --- | --- |
| F2-AC01 | ARCH-01, ENG-02 | Frozen clean install and CI, reviewed package notices, permitted imports only, 44 existing tests retained. |
| F2-AC02 | ENG-01, VAL-01 | Pinned released contract 2 engine, manifest identity, supported capabilities, rejected fixtures and hidden clamps. |
| F2-AC03 | MOD-01, RUN-01 | Immutable revision, retired IDs retained at restart, resolved defaults, seed, ordered inputs, explicit approval invalidated on change. |
| F2-AC04 | RUN-02 | Real worker trace, monotone progress, bounded execution, exactly one terminal outcome under failure, cancellation and timeout races. |
| F2-AC05 | RES-01, VAL-02 | Ten direct versus adapter checkpoints match within the approved policy. Full precision and native warnings preserved. Unusable outputs withheld. |
| F2-AC06 | PROV-01 | Atomic persistent run and artifacts with version, manifest, environment and timing evidence. Restart and interruption recovery demonstrated. |
| F2-AC07 | PROV-01, MOD-01 | Fresh-store export/import, integrity and reference checks, adversarial malformed inputs rejected with no partial writes. |
| F2-AC08 | RUN-01, PROV-01 | Native replay matches 11 checkpoints after import. Missing original engine, unknown policies and unsupported exact endpoints refused. |
| F2-AC09 | VAL-03, ENG-01 | Evidence scope and source remain unchanged through execution, storage, transfer and comparison. No unsupported validation promotion. |
| F2-AC10 | All F2 scope | Traceability, clean verification, direct and browser CI, failure evidence, limitations, separate future priorities and explicit F2 acceptance. |

## 9. Review process

Resolve [F2-D1 through F2-D8](review/f2-plan-decisions.md) in order. Record amendments
and owner decisions before consolidating the plan. The owner authorized commencement of F2 on 2027-01-01.
The specific reference case and exact tooling require owner sign-off before adoption.
Bring changes in architecture, reproduction claims or acceptance scope back for review.
