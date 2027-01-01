import assert from "node:assert/strict";
import test from "node:test";
import { ContractError, parseRecord, migrateRecord } from "@platform/core";
const version = (s) => ({ kind: s, schemaVersion: 1 });
const engine = {
  engineId: "thermal-network",
  engineVersion: "0.2.1",
  contractVersion: 2,
};
const evidence = { evidence: [], physicalValidation: "not-established" };
const identity = { requestId: "q", revisionId: "r", ...engine };
const request = {
  ...version("RunRequest"),
  ...identity,
  parameters: { TA: 360 },
  initialConditions: {},
  boundaryConditions: {},
  settings: {},
  seed: 1,
  approvedActions: [],
};
const intent = {
  ...version("ExecutionIntent"),
  attemptId: "a",
  request,
  runtimeVersion: "0.2.1",
  kernelVersion: "0.4.1",
  adapterBuild: "example",
  manifestDigest: "a".repeat(64),
  nativeContract: "2",
  policy: "fixed-ticks",
  limits: {
    steps: 100,
    chunkSteps: 10,
    checkpointEvery: 10,
    timeoutMs: 30000,
    cancelGraceMs: 1000,
    maxBundleBytes: 16777216,
  },
};
const event = (state, sequence, steps) => ({
  ...version("JobEvent"),
  attemptId: "a",
  state,
  sequence,
  steps,
  simulatedSeconds: steps / 100,
  elapsedMs: sequence,
  diagnostics: [],
});
const artifact = {
  ...version("ArtifactDescriptor"),
  attemptId: "a",
  artifactId: "native",
  role: "native-record",
  nativeFormat: "simengr-run/1",
  mediaType: "application/json",
  byteLength: 1500,
  sha256: "b".repeat(64),
};
function example() {
  return {
    ...version("RunBundle"),
    intent,
    approvalRef: "history-only",
    retiredIds: ["old"],
    revision: {
      ...version("ModelRevision"),
      projectId: "p",
      revisionId: "r",
      domainSchemaId: "thermal",
      domainSchemaVersion: 1,
      componentIds: ["A"],
      payload: {},
      units: {},
      editorMetadata: {},
      assumptions: [],
    },
    descriptor: {
      ...version("EngineDescriptor"),
      ...engine,
      ...evidence,
      manifestSource: "example",
      schemaSource: "example",
      capabilities: ["tick"],
      fixture: false,
      platformTested: false,
    },
    record: {
      ...version("RunRecord"),
      request,
      status: "completed",
      usability: "usable",
      environment: {},
      platformVersion: "0.0.0",
      artifactRefs: ["native"],
      nativeRecordRef: "native",
      diagnostics: [],
      ...evidence,
    },
    events: [
      event("queued", 0, 0),
      event("running", 1, 10),
      event("completed", 2, 100),
    ],
    artifacts: [artifact],
    result: {
      ...version("ResultEnvelope"),
      ...identity,
      ...evidence,
      metadata: {},
      results: [
        {
          key: "TA",
          quantity: "T",
          unit: "K",
          values: [359],
          elementIds: ["A"],
          representation: "full-precision",
        },
      ],
      visualizationSamples: [],
    },
  };
}
for (const wire of [intent, event("running", 1, 10), artifact, example()]) {
  test("F2-AC03/07 " + wire.kind + " version and explicit migration", () => {
    const parsed = parseRecord(wire.kind, wire);
    assert.deepEqual(parsed, wire);
    assert.ok(Object.isFrozen(parsed));
    const source = { ...wire, schemaVersion: 0 };
    assert.throws(() => parseRecord(wire.kind, source), {
      code: "unsupported-version",
    });
    assert.deepEqual(
      migrateRecord(wire.kind, source, 0, (x) => ({ ...x, schemaVersion: 1 })),
      parsed,
    );
    assert.throws(
      () => migrateRecord(wire.kind, source, 0, (x) => x),
      ContractError,
    );
    assert.throws(
      () => parseRecord(wire.kind, { ...wire, extra: true }),
      ContractError,
    );
  });
}
function reject(mutate) {
  const b = JSON.parse(JSON.stringify(example()));
  mutate(b);
  assert.throws(() => parseRecord("RunBundle", b), ContractError);
}
test("F2-AC03 intent freezes limits and refuses mismatched requests and contracts", () => {
  const b = example();
  const parsed = parseRecord("RunBundle", b);
  assert.ok(Object.isFrozen(parsed.intent.request.parameters));
  for (const change of [
    (b) => (b.intent.policy = "cover"),
    (b) => (b.intent.nativeContract = 2),
    (b) => (b.intent.request.contractVersion = 3),
    (b) => (b.intent.kernelVersion = "latest"),
    (b) => (b.intent.attemptId = "r"),
    (b) => (b.intent.limits.steps = 0),
    (b) => (b.intent.limits.chunkSteps = 101),
    (b) => (b.intent.request.seed = 2),
    (b) => (b.descriptor.fixture = true),
    (b) => (b.revision.revisionId = "stale"),
    (b) => (b.retiredIds = ["A"]),
    (b) => (b.intent.request.schemaVersion = 2),
    (b) => (b.intent.manifestDigest = "missing"),
  ])
    reject(change);
});
test("F2-AC04 reject stale, incomplete and contradictory job histories", () => {
  for (const change of [
    (b) => b.events.shift(),
    (b) => (b.events[1].attemptId = "stale"),
    (b) => (b.events[1].sequence = 5),
    (b) => (b.events[2].steps = 99),
    (b) => (b.events[2].elapsedMs = 0),
    (b) => (b.events[2].simulatedSeconds = 0),
    (b) => (b.events[1].steps = 101),
    (b) => (b.events[1] = { ...event("cancelled", 1, 0), reason: "cancelled" }),
    (b) => b.events.pop(),
    (b) => (b.events[2].reason = "timeout"),
    (b) => (b.record.status = "failed"),
  ])
    reject(change);
});
test("F2-AC04 cancelled, timeout and nonconvergence may retain only incomplete evidence", () => {
  for (const reason of ["cancelled", "timeout", "not-converged"]) {
    const b = example();
    delete b.result;
    b.artifacts = [];
    delete b.record.nativeRecordRef;
    b.record.artifactRefs = [];
    const state = reason === "cancelled" ? "cancelled" : "failed";
    b.events[2] = { ...event(state, 2, 10), reason };
    b.record.status = reason === "not-converged" ? reason : state;
    b.record.usability = "unusable";
    assert.deepEqual(parseRecord("RunBundle", b), b);
    b.record.usability = "usable";
    assert.throws(() => parseRecord("RunBundle", b), ContractError);
  }
});
test("F2-AC06/07 artifact identity, format, size, digest shape and links", () => {
  for (const change of [
    (b) => (b.artifacts = []),
    (b) => b.artifacts.push(artifact),
    (b) => (b.artifacts[0].sha256 = "bad"),
    (b) => (b.artifacts[0].nativeFormat = "unknown"),
    (b) => (b.artifacts[0].byteLength = -1),
    (b) => (b.artifacts[0].byteLength = 16777217),
    (b) => (b.artifacts[0].attemptId = "other"),
    (b) => (b.record.nativeRecordRef = "wrong"),
    (b) => b.record.artifactRefs.push("dangling"),
    (b) => delete b.artifacts[0].nativeFormat,
  ])
    reject(change);
});
test("F2-AC05/09 result identity, diagnostics and evidence remain scoped", () => {
  for (const change of [
    (b) => (b.result.requestId = "q2"),
    (b) => (b.result.results = []),
    (b) => (b.result.results[0].elementIds = ["wrong"]),
    (b) => (b.result.engineVersion = "0.3.0"),
    (b) => (b.result.physicalValidation = "not-applicable"),
    (b) => (b.result.physicalValidation = "referenced"),
    (b) => (b.record.usability = "unusable"),
    (b) =>
      b.events[1].diagnostics.push({
        ...version("Diagnostic"),
        code: "blocked",
        source: "fixture",
        pointer: "",
        blocking: true,
        severity: "warning",
        message: "refused",
      }),
  ])
    reject(change);
});
