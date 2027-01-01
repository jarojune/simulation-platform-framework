import type {
  ExecutionIntent,
  JobEvent,
  RunBundle,
  ArtifactDescriptor,
  Records,
  Kind,
} from "@platform/contracts";
import { ContractError } from "./error.js";

function requireField(condition: boolean, code: string, path: string) {
  if (!condition) throw new ContractError(code, path);
}
// JSON-compatible records are already bounded, copied and frozen. Preserve -0.
function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (k) => Object.hasOwn(b, k) && equal(Reflect.get(a, k), Reflect.get(b, k)),
    )
  );
}
function eventShape(e: JobEvent, path: string) {
  requireField(
    (e.state === "queued") === (e.sequence === 0),
    "initial-sequence",
    path + "/sequence",
  );
  if (e.state === "queued")
    requireField(
      e.steps === 0 && e.simulatedSeconds === 0,
      "queued-progress",
      path,
    );
  if (e.state === "failed")
    requireField(
      !!e.reason && e.reason !== "cancelled",
      "failure-reason",
      path + "/reason",
    );
  else
    requireField(
      e.reason === (e.state === "cancelled" ? "cancelled" : undefined),
      "unexpected-reason",
      path + "/reason",
    );
}
function history(bundle: RunBundle) {
  const { intent, events, record } = bundle;
  for (const [i, event] of events.entries()) {
    const path = "/events/" + i;
    eventShape(event, path);
    const prev = events[i - 1];
    requireField(
      event.attemptId === intent.attemptId && event.sequence === i,
      "event-order",
      path,
    );
    requireField(
      event.steps <= intent.limits.steps,
      "step-budget",
      path + "/steps",
    );
    if (prev) {
      requireField(
        prev.state === "running" ||
          (prev.state === "queued" && event.state !== "completed"),
        "transition",
        path + "/state",
      );
      requireField(
        event.steps >= prev.steps &&
          event.simulatedSeconds >= prev.simulatedSeconds &&
          event.elapsedMs >= prev.elapsedMs,
        "progress-regression",
        path,
      );
    }
  }
  const end = events.at(-1)!;
  const expected = end.reason === "not-converged" ? "not-converged" : end.state;
  requireField(
    end.state !== "running" &&
      end.state !== "queued" &&
      expected === record.status,
    "terminal-state",
    "/record/status",
  );
  if (end.state === "completed")
    requireField(
      end.steps === intent.limits.steps,
      "incomplete-run",
      "/events",
    );
  const blocked =
    record.diagnostics.some((d) => d.blocking || d.severity === "error") ||
    events.some((e) =>
      e.diagnostics.some((d) => d.blocking || d.severity === "error"),
    );
  if (blocked || end.state !== "completed")
    requireField(
      record.usability === "unusable",
      "blocked-run",
      "/record/usability",
    );
  requireField(
    !!bundle.result ===
      (record.usability === "usable" || record.usability === "limited"),
    "result-usability",
    "/result",
  );
}
function artifacts(bundle: RunBundle) {
  const refs = new Set(bundle.record.artifactRefs);
  let total = 0;
  let native = false;
  for (const [i, a] of bundle.artifacts.entries()) {
    const path = "/artifacts/" + i;
    requireField(
      a.attemptId === bundle.intent.attemptId && refs.delete(a.artifactId),
      "artifact-reference",
      path,
    );
    if (a.role === "native-record") {
      requireField(
        !native && a.artifactId === bundle.record.nativeRecordRef,
        "native-reference",
        path,
      );
      native = true;
    }
    total += a.byteLength;
    requireField(
      Number.isSafeInteger(total) &&
        total <= bundle.intent.limits.maxBundleBytes,
      "artifact-budget",
      path,
    );
  }
  requireField(
    !refs.size && native === (bundle.record.nativeRecordRef !== undefined),
    "missing-artifact",
    "/record/artifactRefs",
  );
  requireField(
    bundle.record.status !== "completed" || native,
    "missing-native-record",
    "/record/nativeRecordRef",
  );
}
export function checkExecution(
  value: ExecutionIntent | JobEvent | ArtifactDescriptor | RunBundle,
  check: (r: Records[Kind]) => void,
) {
  if (value.kind === "JobEvent") return eventShape(value, "");
  if (value.kind === "ArtifactDescriptor") {
    requireField(
      (value.role === "native-record") === (value.nativeFormat !== undefined),
      "native-format",
      "/nativeFormat",
    );
    return;
  }
  if (value.kind === "ExecutionIntent") {
    const { limits, attemptId, request } = value;
    check(request);
    requireField(
      request.contractVersion === 2,
      "contract-mismatch",
      "/request/contractVersion",
    );
    requireField(
      ![request.revisionId, request.requestId, value.parentAttemptId].includes(
        attemptId,
      ),
      "attempt-collision",
      "/attemptId",
    );
    requireField(
      limits.chunkSteps <= limits.steps &&
        limits.checkpointEvery <= limits.steps,
      "invalid-budget",
      "/limits",
    );
    return;
  }
  const { intent, revision, descriptor, record, result } = value;
  for (const nested of [
    intent,
    revision,
    descriptor,
    record,
    ...value.artifacts,
  ])
    check(nested);
  if (result) check(result);
  const r = intent.request;
  requireField(equal(r, record.request), "request-mismatch", "/record/request");
  requireField(
    revision.revisionId === r.revisionId,
    "revision-mismatch",
    "/revision/revisionId",
  );
  const retired = new Set(value.retiredIds);
  requireField(
    !revision.componentIds.some((id) => retired.has(id)),
    "retired-id",
    "/retiredIds",
  );
  requireField(!descriptor.fixture, "fixture-refused", "/descriptor/fixture");
  for (const source of result ? [descriptor, result] : [descriptor]) {
    requireField(
      source.engineId === r.engineId &&
        source.engineVersion === r.engineVersion &&
        source.contractVersion === r.contractVersion,
      "engine-mismatch",
      "/descriptor",
    );
    requireField(
      equal(source.evidence, record.evidence) &&
        source.physicalValidation === record.physicalValidation,
      "evidence-mismatch",
      "/record/evidence",
    );
  }
  if (result) {
    requireField(
      result.results.length > 0 &&
        result.results.every((row) => row.values.length > 0),
      "empty-result",
      "/result/results",
    );
    requireField(
      result.requestId === r.requestId && result.revisionId === r.revisionId,
      "stale-result",
      "/result",
    );
    const live = new Set(revision.componentIds);
    requireField(
      result.results.every(
        (row) => row.elementIds?.every((id) => live.has(id)) ?? true,
      ),
      "unknown-element",
      "/result/results",
    );
  }
  history(value);
  artifacts(value);
}
