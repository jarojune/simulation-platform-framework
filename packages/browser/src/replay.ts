import type { Json, ResultEnvelope, Diagnostic } from "@platform/contracts";
import {
  firstDifference,
  type RunStore,
  type Difference,
} from "@platform/core";
import { unpack, digest } from "./bundle.js";
import { canonical, bounded } from "./json.js";
import type {
  Preview,
  Frame,
  NativeCheck,
  ReplayComparison,
} from "./protocol.js";

export async function loadReplay(
  store: Pick<RunStore, "exportBundle">,
  sourceId: string,
) {
  const archive = await store.exportBundle(sourceId);
  const { bundle, blobs } = await unpack(archive);
  const { intent, record, artifacts, result } = bundle;
  const trace = artifacts.find((a) => a.role === "trace");
  const native = artifacts.find((a) => a.role === "native-record");
  if (
    intent.attemptId !== sourceId ||
    record.status !== "completed" ||
    record.usability !== "usable" ||
    !result ||
    !trace ||
    !native ||
    artifacts.length !== 2
  )
    throw Error("replay-source-unusable");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const raw = decoder.decode(blobs.get(native.artifactId)!);
  const parsed = bounded(raw, "native");
  if (
    parsed.start !== undefined ||
    parsed.model !== undefined ||
    parsed.events.length !== 0
  )
    throw Error("unsupported-replay-start");
  const frames: Frame[] = bounded(
    decoder.decode(blobs.get(trace.artifactId)!),
    "trace",
  ).frames;
  const binding = Object.freeze({
    sourceId,
    archiveSha256: await digest(archive),
    nativeSha256: native.sha256,
    traceSha256: trace.sha256,
    sameUserAgent: record.environment.userAgent === navigator.userAgent,
  });
  return { bundle, result, raw, frames, binding };
}
export type ReplaySource = Awaited<ReturnType<typeof loadReplay>>;

export function bindReplay(source: ReplaySource, preview: Preview) {
  const { intent, descriptor } = source.bundle;
  const next = preview.intent;
  if (
    next.request.requestId === intent.request.requestId ||
    next.parentAttemptId !== intent.attemptId
  )
    throw Error("fresh-replay-required");
  const expected = {
    ...intent,
    attemptId: next.attemptId,
    parentAttemptId: intent.attemptId,
    request: { ...intent.request, requestId: next.request.requestId },
  };
  if (
    canonical(expected) !== canonical(next) ||
    canonical(descriptor) !== canonical(preview.descriptor)
  )
    throw Error("original-build-or-inputs-unavailable");
  return Object.freeze({ ...preview, replay: source.binding });
}
function deterministic(frame: Frame) {
  const copy = { ...frame };
  Reflect.deleteProperty(copy, "stepMs");
  return copy as unknown as Json;
}
type Mismatch = Difference & { index: number; step: number };
export function compareReplay(
  source: ReplaySource,
  frames: Frame[],
  result: ResultEnvelope,
  native: NativeCheck | undefined,
  diagnostics: readonly Diagnostic[],
): ReplayComparison {
  if (
    !native ||
    typeof native.matched !== "boolean" ||
    !Number.isInteger(native.compared) ||
    native.compared < 1 ||
    native.compared > 11 ||
    (native.matched
      ? native.compared !== 11 || native.difference !== null
      : native.difference?.step !== (native.compared - 1) * 10)
  )
    throw Error("missing-native-proof");
  let first: Mismatch | null = null;
  let matchedFrames = 0;
  for (const [index, frame] of frames.entries()) {
    const diff = firstDifference(
      deterministic(source.frames[index]!),
      deterministic(frame),
    );
    if (diff) first ??= { ...diff, index: index + 1, step: frame.step };
    else matchedFrames++;
  }
  const meta = (r: ResultEnvelope) => ({
    ...r.metadata,
    attemptId: null,
    series: r.results.map(({ key, unit, quantity, representation }) => ({
      key,
      unit,
      quantity,
      representation,
    })),
  });
  const metadata = firstDifference(
    meta(source.result),
    meta(result),
    "/metadata",
  );
  if (metadata) first = { ...metadata, index: 0, step: 0 };
  const diagnosticDiff = firstDifference(
    source.bundle.record.diagnostics,
    diagnostics,
    "/record/diagnostics",
  );
  if (diagnosticDiff && !first)
    first = { ...diagnosticDiff, index: 10, step: 100 };
  const d = native.difference;
  if (d && (!first || d.step <= first.step))
    first = {
      field: "/obs/" + d.key,
      step: d.step,
      index: d.step / 10,
      expected: d.expected,
      actual: d.actual,
    };
  return {
    matched: native.matched && matchedFrames === 10 && !first,
    native,
    matchedFrames,
    comparedFrames: frames.length,
    first,
  };
}
