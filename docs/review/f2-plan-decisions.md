# F2 implementation plan review

**All eight decisions approved and F2 formally accepted on 2027-01-02.**

[Plan](../phase-f2-plan.md) · [F1 acceptance](f1-findings.md) · [Roadmap](../roadmap.md)

The table retains the original recommendations. The approved resolutions under F2.6 govern the final scope, including the deferrals in F2-D5.

| ID | Review question | Recommendation and tradeoff | Decision |
| --- | --- | --- | --- |
| F2-D1 | What must F2 demonstrate? | One bounded real-engine workflow from approval to local storage, export, import and reproducibility. Defer UI, coupling, cloud and studies to protect the integration scope. | Approved 2027-01-02 |
| F2-D2 | Which reference case should be approved? | Use the thermal pair T1 in section 2, with the proposed F2.0 versions. It is runnable now and exercises scalar observables. Water and structured per-element integration need separate evidence. | Approved 2027-01-02 |
| F2-D3 | Where should execution run? | Browser-first dedicated worker, local single-job executor and Node reference harness. Require Chromium in CI. Additional host coverage follows separately. | Approved 2027-01-02 |
| F2-D4 | How should runs fail or stop? | Approve exact inputs and bounds. First accepted terminal transition wins. Preserve diagnostics and incomplete evidence, withhold unusable output and require explicit retry. Review the proposed limits in section 4. | Approved 2027-01-02 |
| F2-D5 | What must survive restart and interchange? | IndexedDB behind a replaceable store, immutable attempts and a bounded portable bundle. This requires migration, eviction and recovery tests. | Approved 2027-01-02 |
| F2-D6 | What qualifies as replay for F2? | Require native replay after import at all 11 checkpoints. The candidate runtime now supports it. | Approved 2027-01-02 |
| F2-D7 | How should the framework handle upstream timing and coupling designs? | Preserve time policy and actual time, reject unsupported operations, keep independent evidence scopes and defer coupled execution. Apply the same-host comparison in section 6. | Approved 2027-01-02 |
| F2-D8 | What controls implementation and closeout? | Adopt F2.0–F2.6 and ten gates. Require explicit case and tool approval, CI for applicable hosts, separate findings and priorities, and formal closeout. | Approved 2027-01-02 |

## Formal plan disposition

The owner requested “Begin F2 implementation” on 2027-01-01. The
[F2.0 compatibility assessment](../f2-0-assessment.md) is underway.
This authorization does not record individual answers to D1–D8 or adopt new pins.

On 2027-01-01 the owner directed “Proceed to F2.1”. This authorizes the contract
and interface step. See [F2.1 scope](../f2-1-contracts.md). The workspace keeps
its existing pins pending adoption of the F2 candidate versions.

On 2027-01-01 the owner directed “commence F2.2”. The [T1 implementation](../f2-2-thermal.md)
uses the proposed F2.0 package versions on the review branch.


## F2.2 acceptance · 2027-01-01

The owner stated “I accept F2.2” for [PR #12](https://github.com/jarojune/simulation-platform-framework/pull/12)
at commit `7c5b5a69979ab44010267f150b06c6df43d2c2d3`. No additional notes were supplied.

Acceptance covers the Thermal Network T1 integration and its pinned versions as
[reviewed](../f2-2-thermal.md). All 57 tests passed. The adapter matched the direct
driver at ten frames and native replay matched all eleven checkpoints. This establishes
same-host integration agreement only. Physical validation remains unestablished.
The broader F2 plan decisions and phase closeout remain separate.

## F2.3 commencement · 2027-01-01

The owner directed “Commence F2.3” following the merge of PR #12. The
[worker implementation](../f2-3-worker.md) exercises the proposed browser tools
and limits on the review branch.

## F2.3 acceptance · 2027-01-01

The owner stated “I accept F2.3” for [PR #13](https://github.com/jarojune/simulation-platform-framework/pull/13)
at commit `ab29275976980ef579f9233ae5df5e8a3bf07d77`. No additional notes were supplied.

Acceptance covers the [T1 worker lifecycle and resource controls](../f2-3-worker.md),
including single-use approvals, ordered progress, cancellation, timeout and failure
handling. All 63 Node tests and five Chromium scenarios passed.
[GitHub Actions](https://github.com/jarojune/simulation-platform-framework/actions/runs/53151505235) passed
on the reviewed commit. Durable storage and restart recovery remain in F2.4.

## F2.4 commencement · 2027-01-01

The owner directed “commence F2.4” after PR #13 merged. The
[storage and portable bundle implementation](../f2-4-storage.md) entered review.

## F2.4 acceptance · 2027-01-01

The owner stated “I accept F2.4” for [PR #14](https://github.com/jarojune/simulation-platform-framework/pull/14)
at commit `990db6e24255d2c5e9d19b626b44cd38715bb1d6`. No additional notes were supplied.

Acceptance covers [IndexedDB storage, interruption recovery and portable bundle exchange](../f2-4-storage.md)
for Thermal Network T1 in Chromium. All 63 Node tests, five worker scenarios and
eight storage scenarios passed. [GitHub Actions](https://github.com/jarojune/simulation-platform-framework/actions/runs/53190413830)
passed on the reviewed commit. The quota test used an injected error. Transaction
rollback used real IndexedDB. Native replay after import remains in F2.5.
The broader F2 decisions and phase closeout remain separate.

## F2.5 commencement · 2027-01-01

The owner directed “Commence F2.5” after PR #14 merged. The [native replay
and reproduction comparison](../f2-5-replay.md) entered review.

## F2.5 acceptance · 2027-01-01

The owner stated “I accept F2.5” for [PR #15](https://github.com/jarojune/simulation-platform-framework/pull/15)
at commit `82bb1956a8cf28478582b15972a41172c1a2cb77`. No additional notes were supplied.

Acceptance covers [native replay after import](../f2-5-replay.md) for the pinned
Thermal Network T1 case in controlled Chromium profiles. All 11 native checkpoints
and ten independent frames matched. The reviewed build passed 65 Node tests,
19 Chromium scenarios and [GitHub Actions](https://github.com/jarojune/simulation-platform-framework/actions/runs/53242895631).
Cross-host reproducibility and physical validation remain unestablished.
Formal F2 closeout was still pending at F2.5.

## F2.6 review

On 2027-01-01 the owner directed “Commence F2.6” after PR #15 merged. The
[findings](f2-findings.md) and [future priorities](f2-future-priorities.md)
were presented for review. On 2027-01-02 the owner approved all eight resolutions below as a group, without amendments or additional notes.

| Decision | Approved resolution · 2027-01-02 |
| --- | --- |
| F2-D1 | Accept one bounded T1 workflow from approval through imported replay. Defer the water application to F3. |
| F2-D2 | Confirm the accepted T1 baseline with kernel 0.4.1, runtime 0.2.1 and thermal-network 0.2.1. |
| F2-D3 | Confirm dedicated workers, Node reference checks, esbuild 0.28.2 and Playwright 1.66.1 with Chromium in CI. |
| F2-D4 | Retain a single active job, 100 steps in chunks of ten, a 30 s deadline, 1 s cancellation grace and one terminal outcome. |
| F2-D5 | Accept IndexedDB v1 and bounded 16 MiB archives. Accept deletion and restore as the data-loss test, with real eviction and schema migration deferred. |
| F2-D6 | Require explicit replay approval, a linked attempt, 11 native checkpoints and ten independent frame comparisons. |
| F2-D7 | Retain exact same-host fixed-step comparisons. Defer coupling, variable-step formats and cross-host guarantees. |
| F2-D8 | Review the ten gates and limitations, then record formal F2 acceptance or requested corrections separately. |

## Formal F2 acceptance · 2027-01-02

The owner stated “I Approve the proposed F2 decisions, formally accept F2.” This statement is the source for F2-D1 through F2-D8 and the separate phase acceptance decision. No additional notes were supplied.

The owner accepted the bounded Thermal Network T1 workflow through F2.6 in [PR #16](https://github.com/jarojune/simulation-platform-framework/pull/16) at [the reviewed commit](https://github.com/jarojune/simulation-platform-framework/commit/9b74c95ba1e18e9c2bf8b0287171031009c55146). All 68 Node tests and 23 Chromium scenarios passed. [GitHub Actions](https://github.com/jarojune/simulation-platform-framework/actions/runs/53246578866) passed on that commit. This completes F2-AC10.

The [findings](f2-findings.md) retain the tested limits. Physical validation and cross-host reproducibility remain unestablished. F3 implementation and package release remain separate decisions.
