import type { ReplayComparison } from "./protocol.js";
import { canonical, bounded, serialize } from "./json.js";
import type {
  ArtifactDescriptor,
  Diagnostic,
  JobEvent,
  ResultEnvelope,
} from "@platform/contracts";
import { parseRecord } from "@platform/core";
import type { Preview, Frame, Reply } from "./protocol.js";

export function validateOutput(
  preview: Preview,
  frames: Frame[],
  message: Extract<Reply, { type: "done" }>,
) {
  const { intent } = preview;
  const r = intent.request;
  const result = parseRecord("ResultEnvelope", message.result);
  const raw = message.nativeRecord;
  if (typeof raw !== "string" || raw.length > intent.limits.maxBundleBytes)
    throw Error("record size");
  const record = bounded(raw, "native");
  if (
    frames.length !== 10 ||
    result.metadata.attemptId !== intent.attemptId ||
    result.metadata.manifestDigest !== intent.manifestDigest ||
    result.metadata.runtimeVersion !== intent.runtimeVersion ||
    result.metadata.kernelVersion !== intent.kernelVersion ||
    result.metadata.adapterBuild !== intent.adapterBuild ||
    result.metadata.nativeContract !== intent.nativeContract ||
    result.metadata.policy !== intent.policy ||
    result.metadata.steps !== intent.limits.steps ||
    result.metadata.timeUnit !== "s" ||
    typeof result.metadata.dt !== "number" ||
    !(result.metadata.dt > 0) ||
    result.metadata.achievedTime !== frames.at(-1)?.obs.t ||
    result.requestId !== r.requestId ||
    result.revisionId !== r.revisionId ||
    result.engineId !== r.engineId ||
    result.engineVersion !== r.engineVersion ||
    result.contractVersion !== 2 ||
    result.physicalValidation !== preview.descriptor.physicalValidation ||
    canonical(result.evidence) !== canonical(preview.descriptor.evidence) ||
    record.format !== "simengr-run/1" ||
    record.engine !== r.engineId ||
    record.version !== r.engineVersion ||
    record.contract !== intent.nativeContract ||
    record.steps !== 100 ||
    record.every !== 10 ||
    record.seed !== r.seed ||
    record.start !== undefined ||
    record.model !== undefined ||
    !Array.isArray(record.events) ||
    record.events.length !== 0 ||
    !Array.isArray(record.checkpoints) ||
    Object.keys(record.params).length !== Object.keys(r.parameters).length ||
    Object.entries(r.parameters).some(([key, v]) => v !== record.params[key]) ||
    record.checkpoints.length !== 11 ||
    record.checkpoints[0].step !== 0 ||
    record.checkpoints[0].obs.t !== 0 ||
    ["TA", "TB", "TC"].some(
      (key) => record.checkpoints[0].obs[key] !== r.parameters[key],
    ) ||
    result.results.length !== 19 ||
    new Set(result.results.map((row) => row.key)).size !== 19
  )
    throw Error("inconsistent output");
  for (const [i, f] of frames.entries()) {
    const cp = record.checkpoints[i + 1];
    if (
      cp.step !== f.step ||
      result.results.some(
        (row) =>
          row.values.length !== frames.length ||
          !Object.is(row.values[i], f.obs[row.key]) ||
          cp.obs[row.key] !== f.obs[row.key],
      )
    )
      throw Error("trace mismatch");
  }
  return { result, raw };
}

export async function report(
  preview: Preview,
  terminal: JobEvent,
  frames: Frame[],
  diagnostics: Diagnostic[],
  output?: { result: ResultEnvelope; raw: string },
  comparison?: ReplayComparison,
  mismatchedRecord?: string,
) {
  const { intent, descriptor } = preview;
  const contents = new Map<string, Uint8Array>();
  const artifacts: ArtifactDescriptor[] = [];
  async function add(id: string, text: string) {
    const bytes = new TextEncoder().encode(text);
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    const sha256 = Array.from(new Uint8Array(hash), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    contents.set(id, bytes);
    artifacts.push(
      parseRecord("ArtifactDescriptor", {
        kind: "ArtifactDescriptor",
        schemaVersion: 1,
        attemptId: intent.attemptId,
        artifactId: id,
        role: id,
        mediaType: "application/json",
        byteLength: bytes.length,
        sha256,
        ...(id === "native-record" ? { nativeFormat: "simengr-run/1" } : {}),
      }),
    );
  }
  await add("trace", serialize({ incomplete: !output, frames }));
  const raw = output?.raw ?? mismatchedRecord;
  if (raw) await add("native-record", raw);
  const record = parseRecord("RunRecord", {
    kind: "RunRecord",
    schemaVersion: 1,
    request: intent.request,
    status:
      terminal.reason === "not-converged" ? "not-converged" : terminal.state,
    usability: output ? "usable" : "unusable",
    environment: {
      host: "dedicated-worker",
      attemptId: intent.attemptId,
      incomplete: !output,
      reason: terminal.reason ?? null,
      ...(preview.replay
        ? { replay: { ...preview.replay, comparison: comparison ?? null } }
        : {}),
    },
    platformVersion: "0.0.0",
    artifactRefs: [...contents.keys()],
    diagnostics,
    evidence: descriptor.evidence,
    physicalValidation: descriptor.physicalValidation,
    ...(raw ? { nativeRecordRef: "native-record" } : {}),
  });
  return {
    record,
    artifacts: Object.freeze(artifacts),
    bytes: {
      async read(id: string) {
        const bytes = contents.get(id);
        if (!bytes) throw Error("unknown artifact");
        return bytes.slice();
      },
    },
    ...(output ? { result: output.result } : {}),
  };
}
