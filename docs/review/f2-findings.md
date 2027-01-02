# F2 closeout review

**Formally accepted on 2027-01-02.** The [merged F2.5 baseline](https://github.com/jarojune/simulation-platform-framework/commit/37e1324fa8b27a804307f0a756d44d47e698ba2a) includes the accepted implementation through native replay. F2.6 adds integrated tests, stricter consistency checks and this review. The [decision register](f2-plan-decisions.md) records the scope of previous acceptances. See [future priorities](f2-future-priorities.md) separately.

## Owner disposition

The owner approved [F2-D1 through F2-D8](f2-plan-decisions.md) and formally accepted the bounded T1 workflow on 2027-01-02. The [reviewed implementation](https://github.com/jarojune/simulation-platform-framework/commit/9b74c95ba1e18e9c2bf8b0287171031009c55146) passed [GitHub Actions](https://github.com/jarojune/simulation-platform-framework/actions/runs/53246578866). This closes all ten F2 gates within that scope.

## What the demonstration establishes

A host approves a thermal pair, a dedicated worker advances 100 fixed steps, and IndexedDB preserves the attempt. After a browser restart, the suite exports the stored bytes to a separate empty profile. A freshly approved child reproduces all 11 native checkpoints and ten frames of 19 observables each. Both attempts survive a further restart. The parent archive remains byte-identical.

The [direct baseline](../../tests/integration/t1.json) ends at 1.6736000000000022 s with TA at 359.68127659348244 K, TB at 280.31872340651756 K and TC at 300 K. Agreement establishes integration and same-host reproducibility. It establishes neither experimental accuracy nor suitability for a particular engineering decision.

## Traceability

| Gate | Requirements | Executable evidence | Finding within T1 scope |
| --- | --- | --- | --- |
| F2-AC01 | ARCH-01, ENG-02 | [Pins and notices](../../tests/f2-conformance.test.mjs), [boundaries](../../tests/workspace.test.mjs), [CI](../../.github/workflows/foundation.yml) | The frozen workspace retains all 44 F1 checks. Import rules isolate native code from the browser host. |
| F2-AC02 | ENG-01, VAL-01 | [Resolution](../../tests/f2-conformance.test.mjs), [registry](../../tests/adapters.test.mjs), [thermal adapter](../../tests/thermal.test.mjs) | Published contract 2 identity and driver readback agree. Missing parameters, invalid ranges, fixture substitution and unsupported policy are refused. |
| F2-AC03 | MOD-01, RUN-01 | [Approvals](../../tests/worker.test.mjs), [revision history](../../tests/integration/storage.mjs) | The immutable request carries eight explicit inputs, seed 1 and no actions. Substituted grants, reused attempts, forks and retired component IDs fail. |
| F2-AC04 | RUN-02 | [Worker](../../tests/integration/browser.mjs), [clock](../../tests/worker.test.mjs), [restart](../../tests/integration/storage.mjs) | One terminal outcome survives cancellation, deadline expiry and late traffic. The blocked-worker and crash cases withhold results. |
| F2-AC05 | RES-01, VAL-02 | [Reference](../../tests/thermal.test.mjs), [worker comparison](../../tests/integration/browser.mjs), [warning preservation](../../tests/integration/storage.mjs) | All ten frames agree at full precision. Injected warnings retain their original fields. Blocking errors prevent usable output. |
| F2-AC06 | PROV-01 | [Atomic commit and recovery](../../tests/integration/storage.mjs) | The journal retains ordered progress. A final commit aborted at step 100 recovers as interrupted with no published result. |
| F2-AC07 | PROV-01, MOD-01 | [Exchange and rollback](../../tests/integration/storage.mjs), [contract invariants](../../tests/execution.test.mjs) | Transfer preserves bytes and signed zero. Invalid references, conflicting metadata, corruption, duplicate keys, unsupported versions and conflicting attempts are refused. |
| F2-AC08 | RUN-01, PROV-01 | [Imported replay](../../tests/integration/storage.mjs), [native refusal cases](../../tests/thermal.test.mjs) | Native replay matches 11 checkpoints. An altered TA at step 50 or diagnostic at step 40 fails comparison. Missing native proof cannot pass. |
| F2-AC09 | VAL-03, ENG-01 | [Evidence chain](../../tests/integration/storage.mjs), [scope checks](../../tests/conformance.test.mjs) | Original and replay descriptor, record and result preserve the integration source, scope, version and limitations. Physical validation remains not-established. |
| F2-AC10 | All F2 scope | [Traceability](../../tests/f2-conformance.test.mjs), [verification](../../.github/workflows/foundation.yml) | The owner approved all eight decisions and formally accepted F2 on 2027-01-02 after verification passed. |

## Closeout corrections and failure evidence

The initial malformed-import test exposed a gap. An archive with a recomputed checksum could report a terminal simulation time later than the last frame. The importer now compares terminal progress with the preceding event, checks the recorded reason and diagnostic history, and enforces the T1 limits and trace sequence. It also rejects inconsistent time units, nonpositive timesteps and unsupported native starts. The corrections affect validation only. No engine equations, tolerances or dependencies changed.

| Exercise | Observed outcome |
| --- | --- |
| Cancellation and controlled deadline during real worker execution | Three frames and the injected warning survived restart at step 30. Both attempts remained unusable and ineligible for replay. |
| Writer still active or abandoned | A second connection skipped the live owner. Reopening recovered the abandoned journal at step 10. |
| Storage failure | An injected quota error and real transaction aborts left no partial import. A separate finalization abort preserved the journal. |
| Simulated storage loss | Explicit database deletion left an empty store. Backup restoration was byte-exact. Opening a newer database version failed closed. |
| Altered, rehashed source | A native observable discrepancy and a frame-only diagnostic discrepancy were independently detected. Original source bytes survived. |

## Verification and limitations

Follow the [clean installation instructions](../../README.md#workspace-checks). Run `pnpm verify` for all checks or `pnpm conformance:f2` for focused tests after installing the browser. The full suite contains 68 Node tests and 23 Chromium scenarios across two browser suites. Review CI on the exact pull request head. The automated mapping checks IDs and references. It cannot grant acceptance.

- Local verification used Node 24.24.0, pnpm 10.28.0 and Chromium 158.0.8127.0 via CHROMIUM_PATH. CI installs the Playwright headless shell. The comparison is within each host.
- The native packages are kernel 0.4.1, runtime 0.2.1 and thermal-network 0.2.1. Their MIT notices credit Simulation Engine Repository contributors. The test tools are esbuild 0.28.2 (MIT, Evan Wallace) and Playwright 1.66.1 (Apache-2.0, Microsoft). Preserve applicable licenses, NOTICE and third-party notices if redistributed. No browser binary ships here.
- The workspace audit reported three moderate findings in minimatch and @isaacs/nonrecursive-glob-match, with none high or critical. See [priorities](f2-future-priorities.md) for follow-up.
- Deadlines use a controlled clock in the restart test. Quota exhaustion and a warning were injected. Database deletion models data loss. Real eviction timing, an older schema migration, browser diversity and cross-machine equality remain untested.
- The 16 MiB archive is plaintext. Checksums identify byte changes, not authorship. Imported evidence remains untrusted. Storage is origin-specific and can be cleared. Backups are required for retention.
- Fixed ticks, one local job and the T1 scalar profile bound this finding. No water application, coupling, exact time endpoint, measured validation or package publication is included.
