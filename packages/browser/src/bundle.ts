import { integrity } from "./integrity.js";
import { bounded, canonical } from "./json.js";
import type { ArtifactSource } from "@platform/core";
import { parseRecord } from "@platform/core";
import type { ModelRevision, RunBundle } from "@platform/contracts";
import { pairLimits, type Frame } from "./protocol.js";
import { validateOutput } from "./output.js";

const max = pairLimits.maxBundleBytes;
const utf8 = new TextEncoder();
const decode = (bytes: Uint8Array) =>
  new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);

export function lineage(history: readonly ModelRevision[]) {
  const ids = new Set<string>(),
    retired = new Set<string>();
  let prev: ModelRevision | undefined;
  if (!history.length || history.length > 256) throw Error("lineage-length");
  for (const revision of history) {
    const live = new Set(revision.componentIds);
    if (
      revision.parentRevisionId !== prev?.revisionId ||
      (prev && prev.projectId !== revision.projectId) ||
      ids.has(revision.revisionId)
    )
      throw Error("revision-fork");
    for (const id of live) if (retired.has(id)) throw Error("retired-id");
    for (const id of prev?.componentIds ?? [])
      if (!live.has(id)) retired.add(id);
    ids.add(revision.revisionId);
    prev = revision;
  }
  return Array.from(retired).sort();
}
export async function digest(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", bytes.slice());
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
function base64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
type Entry = { id: string; base64: string };
type Payload = {
  format: "platform-run/1";
  history: readonly ModelRevision[];
  bundle: RunBundle;
  entries: Entry[];
};

export async function encode(
  bundle: RunBundle,
  history: readonly ModelRevision[],
  source: ArtifactSource,
) {
  if (
    bundle.artifacts.length > 32 ||
    bundle.artifacts.reduce((sum, d) => sum + d.byteLength, 0) > max
  )
    throw Error("artifact-budget");
  const entries: Entry[] = [];
  for (const d of bundle.artifacts) {
    const bytes = await source.read(d.artifactId);
    if (bytes.byteLength !== d.byteLength || bytes.byteLength > max)
      throw Error("artifact-length");
    entries.push({ id: d.artifactId, base64: base64(bytes) });
  }
  const payload: Payload = {
    format: "platform-run/1",
    history,
    bundle,
    entries,
  };
  const body = utf8.encode(canonical(payload));
  if (body.length > max) throw Error("bundle-size");
  const wire = utf8.encode(canonical({ payload, sha256: await digest(body) }));
  await unpack(wire);
  return wire;
}

export async function unpack(bytes: Uint8Array) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > max)
    throw Error("bundle-size");
  const outer = bounded(decode(bytes));
  const p: Payload = outer.payload;
  if (
    Object.keys(outer).length !== 2 ||
    p.format !== "platform-run/1" ||
    Object.keys(p).length !== 4 ||
    !Array.isArray(p.entries) ||
    p.entries.length > 32 ||
    !Array.isArray(p.history) ||
    p.history.length > 256
  )
    throw Error("bundle-format");
  if (outer.sha256 !== (await digest(utf8.encode(canonical(p)))))
    throw Error("bundle-checksum");
  const bundle = parseRecord("RunBundle", p.bundle);
  const { intent, revision, descriptor, artifacts, record, result } = bundle;
  const history = p.history.map((r) => parseRecord("ModelRevision", r));
  if (
    bytes.length > intent.limits.maxBundleBytes ||
    p.entries.length !== artifacts.length ||
    canonical(history.at(-1)) !== canonical(revision) ||
    canonical(lineage(history)) !== canonical(bundle.retiredIds)
  )
    throw Error("bundle-reference");
  if (
    canonical(revision.payload) !== canonical(intent.request.parameters) ||
    record.environment.attemptId !== intent.attemptId ||
    record.environment.incomplete !== (record.status !== "completed") ||
    canonical(record.environment.integrity) !== canonical(integrity) ||
    !Object.hasOwn(integrity, "@simengr/kernel@" + intent.kernelVersion) ||
    !Object.hasOwn(integrity, "@simengr/runtime@" + intent.runtimeVersion) ||
    !Object.hasOwn(
      integrity,
      "@simengr/" +
        intent.request.engineId +
        "@" +
        intent.request.engineVersion,
    ) ||
    record.environment.storageVersion !== 1
  )
    throw Error("provenance-mismatch");
  const blobs = new Map<string, Uint8Array>();
  for (const [i, d] of artifacts.entries()) {
    const entry = p.entries[i]!;
    if (
      Object.keys(entry).length !== 2 ||
      entry.id !== d.artifactId ||
      typeof entry.base64 !== "string" ||
      entry.base64.length !== 4 * Math.ceil(d.byteLength / 3) ||
      blobs.has(entry.id)
    )
      throw Error("artifact-entry");
    const raw = Uint8Array.from(atob(entry.base64), (c) => c.charCodeAt(0));
    if (
      raw.length !== d.byteLength ||
      base64(raw) !== entry.base64 ||
      (await digest(raw)) !== d.sha256
    )
      throw Error("artifact-integrity");
    blobs.set(entry.id, raw);
  }
  if (record.status === "completed") {
    const trace = artifacts.find((d) => d.role === "trace");
    if (!trace || !result || !record.nativeRecordRef)
      throw Error("missing-results");
    const t = bounded(decode(blobs.get(trace.artifactId)!), "trace");
    if (t.incomplete !== false || !Array.isArray(t.frames))
      throw Error("partial-results");
    const frames: Frame[] = t.frames;
    const progress = bundle.events.filter((e) => e.state === "running");
    if (
      progress.length !== frames.length ||
      frames.some(
        (f, i) =>
          f.step !== (i + 1) * 10 ||
          progress[i]?.steps !== f.step ||
          progress[i]?.simulatedSeconds !== f.obs.t,
      )
    )
      throw Error("trace-progress");
    validateOutput({ revision, intent, descriptor, diagnostics: [] }, frames, {
      type: "done",
      sequence: 11,
      attemptId: intent.attemptId,
      result,
      nativeRecord: decode(blobs.get(record.nativeRecordRef)!),
    });
  }
  return { bundle, history, blobs };
}
