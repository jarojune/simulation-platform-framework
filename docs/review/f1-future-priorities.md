# Priorities after the F1 review

These recommendations are separate from the [current findings](f1-findings.md).
The [roadmap](../roadmap.md) governs sequencing. F2 work requires formal F1 acceptance.

## First decisions for F2

1. Recheck the [release inventory](../f1-0-assessment.md). Select a bounded reference
   case with a released engine, kernel and runtime. Record exact versions, licenses,
   manifest, supported outputs and verification artifacts. The thermal candidate
   remains provisional. Use the [native gap register](../engine-candidates.md) if
   a capability is missing.
2. Establish a real execution boundary with bounded resources, cancellation, timeouts,
   failure handling and diagnostics. Compare the same case through the framework and
   direct upstream execution. Document what that comparison establishes.
3. Persist request, revision, native record, original diagnostics, evidence and environment.
   Demonstrate export/import and replay with an explicit policy for signed zero, tagged
   numeric values, version mismatches and interrupted runs. Preserve retired IDs across
   restarts and define revision branching before supporting it.

## Subsequent work

- Extend unit handling for the selected application. Test absolute temperatures separately
  from differences. Add supported-browser checks for generated validators.
- Reassess the temporary lint dependency override at the next tooling update. Refresh
  dependency and license checks before introducing runtime packages.
- For measured comparisons, define the dataset, applicable model and range, uncertainty,
  criteria and metrics before evaluating results. Keep engine and application claims
  separate. The framework's current evidence references provide provenance only.
