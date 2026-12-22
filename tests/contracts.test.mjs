import assert from "node:assert/strict";
import test from "node:test";
import { schemas } from "@platform/contracts";
import {
  parseRecord,
  revisionLine,
  migrateRecord,
  ContractError,
} from "@platform/core";
const engine = {
  engineId: "synthetic",
  engineVersion: "0.1.0",
  contractVersion: 2,
};
const status = { evidence: [], physicalValidation: "not-established" };
const draft = {
  projectId: "p",
  componentIds: ["a", "b"],
  payload: { a: { name: "A" }, b: { name: "B" } },
  domainSchemaId: "synthetic",
  domainSchemaVersion: 1,
  assumptions: ["fixed"],
  units: { length: "m" },
  editorMetadata: { color: "red" },
};
const wire = (kind, data) => ({ kind, schemaVersion: 1, ...data });
const request = wire("RunRequest", {
  ...engine,
  requestId: "q",
  revisionId: "r",
  parameters: { n: 3 },
  initialConditions: {},
  boundaryConditions: {},
  seed: 1,
  settings: {},
  approvedActions: [],
});
const diagnostic = wire("Diagnostic", {
  code: "fixture.warn",
  severity: "warning",
  blocking: false,
  source: "fixture",
  pointer: "/a~1b",
  message: "Synthetic",
  nativeCode: "W1",
  nativeData: { special: { tag: "nan" } },
});
const series = {
  key: "length",
  quantity: "length",
  unit: "m",
  values: [0, 1.123456789012345],
  elementIds: ["a", "b"],
  representation: "full-precision",
};
const examples = {
  Project: wire("Project", {
    projectId: "p",
    metadata: {},
    revisionIds: ["r"],
    studyIds: ["s"],
  }),
  ModelRevision: wire("ModelRevision", { ...draft, revisionId: "r" }),
  EngineDescriptor: wire("EngineDescriptor", {
    ...engine,
    ...status,
    manifestSource: "fixture",
    schemaSource: "fixture",
    fixture: true,
    capabilities: [],
    platformTested: false,
  }),
  RunRequest: request,
  Diagnostic: diagnostic,
  ResultEnvelope: wire("ResultEnvelope", {
    ...engine,
    ...status,
    requestId: "q",
    revisionId: "r",
    metadata: {},
    results: [series],
    visualizationSamples: [],
  }),
  RunRecord: wire("RunRecord", {
    request,
    status: "failed",
    usability: "unusable",
    environment: {},
    platformVersion: "0.1.0",
    artifactRefs: [],
    diagnostics: [diagnostic],
    ...status,
  }),
  Study: wire("Study", {
    studyId: "s",
    projectId: "p",
    scenarioIds: ["case"],
    requestIds: ["q"],
  }),
};
const reject = (kind, patch) =>
  assert.throws(
    () => parseRecord(kind, { ...examples[kind], ...patch }),
    ContractError,
  );
for (const [kind, fixture] of Object.entries(examples)) {
  test("AC-03 schema, roundtrip and refusal: " + kind, () => {
    assert.equal(schemas[kind].$id, "urn:simulation-platform:" + kind + ":1");
    const result = parseRecord(kind, JSON.parse(JSON.stringify(fixture)));
    assert.deepEqual(result, fixture);
    assert.ok(Object.isFrozen(result));
    reject(kind, { schemaVersion: 2 });
    reject(kind, { schemaVersion: "1" });
    reject(kind, { extra: true });
    const missing = { ...fixture };
    delete missing[schemas[kind].required.at(-1)];
    assert.throws(() => parseRecord(kind, missing), ContractError);
  });
}
test("AC-03 migration requires an explicit source and valid target", () => {
  const synthetic = { ...examples.Project, schemaVersion: 0 };
  assert.throws(() => parseRecord("Project", synthetic), {
    code: "unsupported-version",
  });
  assert.deepEqual(
    migrateRecord("Project", synthetic, 0, (x) => ({ ...x, schemaVersion: 1 })),
    examples.Project,
  );
  assert.throws(
    () => migrateRecord("Project", synthetic, 9, (x) => x),
    ContractError,
  );
  assert.throws(
    () => migrateRecord("Project", synthetic, 0, (x) => x),
    ContractError,
  );
});
test("AC-04 identity survives reorder and rename, deletion retires an ID", () => {
  let n = 0;
  const create = revisionLine(() => String(++n));
  const source = JSON.parse(JSON.stringify(draft));
  const first = create(source);
  source.payload.a.name = "new";
  source.componentIds.reverse();
  const next = create(source);
  assert.equal(first.payload.a.name, "A");
  assert.equal(next.payload.a.name, "new");
  assert.deepEqual(next.componentIds, ["b", "a"]);
  assert.equal(next.parentRevisionId, first.revisionId);
  assert.throws(() => {
    first.payload.a.name = "bad";
  }, TypeError);
  create({ ...source, componentIds: ["b"], payload: { b: { name: "B" } } });
  assert.throws(() => create(source), { code: "retired-id" });
  assert.throws(() => create({ ...draft, projectId: "other" }), {
    code: "project-mismatch",
  });
  reject("ModelRevision", { componentIds: ["a", "a"] });
  reject("ModelRevision", { componentIds: [" "] });
  reject("ModelRevision", { parentRevisionId: "r" });
  const duplicate = revisionLine(() => "r");
  duplicate(draft);
  assert.throws(() => duplicate(draft), ContractError);
});
test("AC-04 request copy preserves signed zero and refuses lossy inputs", () => {
  const input = { ...request, parameters: { n: -0 } };
  const output = parseRecord("RunRequest", input);
  input.parameters.n = 9;
  assert.ok(Object.is(output.parameters.n, -0));
  assert.ok(Object.isFrozen(output.parameters));
  for (const n of [NaN, Infinity, undefined, 1n, new Date(), Array(3)])
    reject("RunRequest", { parameters: { n } });
  reject("RunRequest", { seed: "1" });
  reject("RunRequest", { engineVersion: "latest" });
  reject("RunRequest", { parameters: JSON.parse('{"__proto__":{}}') });
  reject("RunRequest", {
    parameters: {
      get x() {
        throw new Error("getter read");
      },
    },
  });
  const cyclic = {};
  cyclic.x = cyclic;
  reject("RunRequest", { parameters: cyclic });
  reject("RunRequest", { parameters: { x: "a".repeat(4000001) } });
  reject("RunRecord", { request: { ...request, schemaVersion: 2 } });
  reject("Diagnostic", { pointer: "/bad~2" });
});
test("AC-07 preserve full precision and separate samples", () => {
  reject("ResultEnvelope", { results: [{ ...series, elementIds: ["a"] }] });
  reject("ResultEnvelope", { results: [series, series] });
  reject("ResultEnvelope", {
    results: [{ ...series, representation: "sample" }],
  });
  reject("ResultEnvelope", { results: [{ ...series, values: ["0", 1] }] });
});
const measured = {
  schemaVersion: 1,
  ...engine,
  kind: "physical",
  target: "application",
  scope: "synthetic example",
  source: "fixture",
  limitations: "no real data",
  phenomenon: "length",
  dataset: "mock",
  conditions: "fixed",
  validatedRange: "1-2 m",
  measurementUncertainty: "0.01 m",
  criteria: "error below 0.1 m",
  metrics: "absolute error",
  results: "0.02 m",
};
for (const kind of ["EngineDescriptor", "RunRecord", "ResultEnvelope"])
  test("AC-09 scoped evidence: " + kind, () => {
    const ref = { physicalValidation: "referenced", evidence: [measured] };
    const record = parseRecord(kind, { ...examples[kind], ...ref });
    assert.deepEqual(record.evidence, [measured]);
    reject(kind, { physicalValidation: "referenced" });
    reject(kind, { evidence: [measured] });
    for (const patch of [
      { engineVersion: "0.2.0" },
      { engineId: "other" },
      { contractVersion: 1 },
      { limitations: "" },
      { schemaVersion: 2 },
    ]) {
      reject(kind, { ...ref, evidence: [{ ...measured, ...patch }] });
    }
    const incomplete = { ...measured };
    delete incomplete.measurementUncertainty;
    reject(kind, { ...ref, evidence: [incomplete] });
    const numerical = {
      ...engine,
      schemaVersion: 1,
      source: "fixture",
      kind: "numerical",
      scope: "case",
      limitations: "software only",
    };
    reject(kind, { ...ref, evidence: [numerical] });
    assert.equal(
      parseRecord(kind, { ...examples[kind], evidence: [numerical] })
        .physicalValidation,
      "not-established",
    );
  });
