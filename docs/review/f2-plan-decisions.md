# F2 implementation plan review

**Draft 0.1 · 2026-12-22 · All decisions open**

[Plan](../phase-f2-plan.md) · [F1 acceptance](f1-findings.md) · [Roadmap](../roadmap.md)

Each question is a proposal. Record the owner's response, notes, date and source with
each decision. Approval of the preceding phase does not decide these questions.

| ID | Review question | Recommendation and tradeoff | Decision |
| --- | --- | --- | --- |
| F2-D1 | What must F2 demonstrate? | One bounded real-engine workflow from approval to local storage, export, import and reproducibility. Defer UI, coupling, cloud and studies to protect the integration scope. | Open |
| F2-D2 | Which reference case should be approved? | Use the thermal pair T1 in section 2, subject to release recheck. It is runnable now and exercises scalar observables. Water and structured per-element integration need separate evidence. | Open |
| F2-D3 | Where should execution run? | Browser-first dedicated worker, local single-job executor and Node reference harness. Require Chromium in CI. Additional host coverage follows separately. | Open |
| F2-D4 | How should runs fail or stop? | Approve exact inputs and bounds. First accepted terminal transition wins. Preserve diagnostics and incomplete evidence, withhold unusable output and require explicit retry. Review the proposed limits in section 4. | Open |
| F2-D5 | What must survive restart and interchange? | IndexedDB behind a replaceable store, immutable attempts and a bounded portable bundle. This requires migration, eviction and recovery tests. | Open |
| F2-D6 | What qualifies as replay for F2? | Accept clearly labeled, pinned framework re-execution for T1 if native replay remains unavailable. Require the native path when supported. Alternatively hold F2 acceptance until a native record API ships. | Open |
| F2-D7 | How should the framework handle upstream timing and coupling designs? | Preserve time policy and actual time, reject unsupported operations, keep independent evidence scopes and defer coupled execution. Apply the same-host comparison in section 6. | Open |
| F2-D8 | What controls implementation and closeout? | Adopt F2.0–F2.6 and ten gates. Require explicit case and tool approval, CI for applicable hosts, separate findings and priorities, and formal closeout. | Open |

## Formal plan disposition

Pending structured review. No F2 implementation, dependency adoption or acceptance
of a reduced reproduction requirement is implied by this draft.
