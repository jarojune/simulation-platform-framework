# F2.1 — Execution contracts and host interfaces

The [F2 plan](phase-f2-plan.md) assigns F2.1 the data model, validation and import
boundaries. The four records below extend the public schema registry. Existing F1
record formats and dependency pins stay unchanged.

## Public data model

Use `parseRecord(kind, input)` from @platform/core on decoded data. The parser
validates the versioned schema and cross-record constraints and returns a frozen
copy. Types and JSON Schema 2020-12 definitions come from @platform/contracts.
The only supported version for each new kind is 1. Migration requires an explicit
converter, a known source and target revalidation. No legacy F2 format is assumed.

| Kind | Contract |
| --- | --- |
| ExecutionIntent | One attempt, optional parent attempt, exact F1 request, runtime and kernel versions, adapter build, manifest SHA-256, fixed tick policy, step budget, chunk size, checkpoint interval, deadline, cancellation grace and bundle byte budget. |
| JobEvent | Attempt ID, contiguous zero-based sequence, state, cumulative steps, simulated seconds, elapsed milliseconds, diagnostics and applicable terminal reason. |
| ArtifactDescriptor | Attempt-scoped ID, role, media type, byte count and lowercase SHA-256 hex digest. Only native records carry a native format. |
| RunBundle | Terminal manifest linking intent, revision, retired IDs, descriptor, approval reference, events, final run record, artifact descriptors and optional result. |

The [F2.0 probe](f2-0-assessment.md) informs the initial native profile. Preserve the
literal string "2" alongside the platform contract number 2. Accept fixed-ticks and
simengr-run/1 only. Unknown policies, formats and fixture descriptors fail closed.
A completed attempt must link exactly one native record. Incomplete attempts may
retain partial evidence. Every artifact reference must resolve exactly once.

## Lifecycle and trust

An event stream begins queued at zero progress, continues through running events
and ends once. Queued attempts can also fail or cancel before dispatch. Timeout,
interruption and nonconvergence use a failed event with a specific reason. Keep
nonconvergence as the native run outcome. A successful completion accounts for
the full step budget. Regressing counters, stale attempt IDs and later events fail.
A blocking diagnostic or error forces unusable status. Only usable or limited
records expose a result. The request, evidence, engine identity, revision and
component references must agree throughout the bundle.

An imported approvalRef is historical provenance. ApprovalPort returns an in-memory
grant and its exact immutable intent. ExecutionPort receives the pair, emits ordered
events with asynchronous acknowledgement and returns records plus a byte source.
The host must check grant identity against its own issuance state at dispatch.
The symbol type prevents accidental use of a JSON string in typed code. It cannot
authenticate a caller. Keep it host-side when sending work to a worker.

RunStore defines creation, append, finalization, retrieval, listing, artifact access
and portable exchange. ArtifactSource keeps bytes separate from metadata.
Validation checks declared sizes against the intent and digest syntax. Actual byte
limits, digest verification, original native bytes, transactional storage, replay and
transport authorization belong to the later implementation steps. An importing
host must impose its own byte caps regardless of a bundle's declared budget.

## Dependencies and verification

Dependency-cruiser reserves native and browser source paths. Native code can use
public core and contracts entries and upstream packages. Browser code may access
the native entry only from its worker directory. Core and contracts remain isolated.
The [boundary tests](../tests/workspace.test.mjs) deliberately violate these rules
in temporary source trees. Native and browser packages remain future work.

Run `pnpm verify` from the workspace root. [Contract fixtures](../tests/execution.test.mjs)
exercise F2-AC03 through AC07 and AC09 at the schema level. [Type checks](../tests/types.ts)
exercise host interfaces, immutability and refusal of a historical approval reference.
Fixture digests and values are synthetic. No engine run, database or physical validation
claim follows from these checks.
