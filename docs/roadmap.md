# Development roadmap

Status: F0 accepted by owner on 2026-12-21; F1 formally accepted 2026-12-22. F2 formally accepted 2027-01-02. Phase boundaries are capability-based
acceptance gates, not calendar commitments.

| Phase | Deliverable | Exit gate |
| --- | --- | --- |
| F0 | Architecture and requirements, repository foundation, review workflow | All ten decisions consolidated; foundation checks pass; owner explicitly accepts F0. |
| F1 | Shared model/run contracts, scoped validation evidence references, validation, registry and fixture adapter | Schemas versioned; units and stable IDs tested; invalid inputs rejected; layer checks pass. |
| F2 | Execution, run store, provenance including validation evidence and actual engine integration | Reproducible bounded case on pinned released engine; failure/cancel handling and diagnostics tested; export/import replay. |
| F3 | Water reference workflow: editor, run, tables/visualization and report; basic measured-data comparisons; thermal reuse spike | End-to-end workflow proven; numerical mapping checked; model scope disclosed; reusable components demonstrated. |
| F4 | Studies, reusable physical validation/statistical comparison and optional controlled AI assistance | Repeatable sweeps, scenario comparisons and approved AI tool actions; evidence-based evaluation. |
| F5+ | Optimization, calibration, uncertainty, advanced validation, coupling and additional application editions | Separate numerical/physical verification and reference workflow acceptance for each capability. |

F0–F3 need not wait for all upstream Phase 5 engines. Use documented interface fixtures for
unfinished dependencies; mock-based acceptance cannot substitute for actual engine tests.
If the pipe-network engine is not released when needed, demonstrate F2 against a suitable
released engine and defer the water workflow's real-engine acceptance.

## F2 closeout

The owner approved [all eight decisions](review/f2-plan-decisions.md) and accepted the bounded Thermal Network T1 workflow through F2.6. The [findings](review/f2-findings.md) document the ten gates and limitations. Review [future priorities](review/f2-future-priorities.md) separately.

## Original sequence after F0

1. Pin upstream contract and identify released package/version candidates.
2. Specify model revisions, engine capability records, run requests, outcomes and diagnostics.
3. Create fixture adapter and conformance tests for the platform boundary.
4. Implement one actual adapter and deterministic run lifecycle, with artifact storage.
5. Agree a bounded water-network case with inputs and expected checks; implement application
   workflow only when dependencies and scope permit.
6. Repeat with a thermal case; record what was genuinely reused and what should stay domain-specific.

Water reference scope: begin with supported fixed-boundary, steady-state network configurations;
do not claim pump, tank, transient, water-quality or field calibration support until engine
coverage and validation exist. Thermal reference scope to be agreed against a released engine.

## Physical validation development (F1-D5)

- F1: scope-specific evidence-reference contracts only.
- F2: preserve validation evidence through execution and provenance.
- F3: basic measured-data comparison in reference applications where suitable evidence exists.
- F4: reusable validation studies, dataset/reference management, comparison metrics, uncertainty-aware
  acceptance, visualization and traceable reports.
- F5+: calibration, uncertainty quantification and advanced validation capabilities.

Detailed capabilities and measured-data acceptance cases require approval at each relevant phase;
no physical validation claim follows from an evidence-reference contract or fixture.

## Phase governance

Before each phase: propose the detailed plan, required decisions and measurable acceptance criteria.
Implement only approved scope. Run automated verification, conduct formal review and obtain explicit
owner acceptance before declaring the phase complete. Track scope changes in issues/ADRs; preserve
separate records of current implementation findings and future development priorities. Route engine
capability gaps to the [candidate register](engine-candidates.md) and evaluate native candidates first.

See the [F1 implementation plan](phase-f1-plan.md). [F1.0](f1-0-assessment.md) records tool approval. F2/F3 reference cases require separate approval. See
[future development priorities](review/f0-future-priorities.md). No calendar estimates, market claims,
or readiness certifications are established by this plan.
