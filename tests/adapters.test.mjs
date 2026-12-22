import test from "node:test";
import assert from "node:assert/strict";
import {
  createRegistry,
  createFixtureAdapter,
  parseRecord,
  ContractError,
} from "@platform/core";
import { duration, graph } from "./fixtures/revisions.mjs";
import { network, scalar, kernelUnits } from "./fixtures/domains.mjs";
import {
  manifest,
  networkSpec,
  timerSpec,
  precise,
} from "./fixtures/adapters.mjs";
const options = { requestId: "q1", seed: 0 };
const registry = createRegistry([manifest(network), manifest(scalar)]);
const adapter = (spec = networkSpec) =>
  createFixtureAdapter(registry, spec, kernelUnits);
const prepare = () => adapter().prepare(graph(), options);
test("AC-06 exact selection, immutable manifest and fixture-only intent", () => {
  const input = manifest(network);
  const local = createRegistry([input, { ...input, engineVersion: "0.2.0" }]);
  input.capabilities.length = 0;
  input.fixture = false;
  const query = { ...network, intent: "fixture" };
  const chosen = local.select(query);
  assert.ok(Object.isFrozen(chosen.capabilities));
  assert.equal(chosen.engineVersion, "0.1.0");
  assert.equal(chosen.platformTested, false);
  assert.equal(
    local.select({ ...query, engineVersion: "0.2.0" }).engineVersion,
    "0.2.0",
  );
  for (const patch of [
    { engineId: "other" },
    { engineVersion: undefined },
    { engineVersion: "latest" },
    { contractVersion: 3 },
    { capability: "unknown" },
    { intent: "production" },
    { intent: undefined },
  ]) {
    assert.throws(() => local.select({ ...query, ...patch }), ContractError);
  }
  assert.throws(() => createRegistry([chosen, chosen]), {
    code: "duplicate-engine",
  });
  assert.throws(
    () => createRegistry([{ ...chosen, contractVersion: 3 }]),
    ContractError,
  );
  assert.throws(
    () => adapter({ ...networkSpec, binding: { ...network, fixture: false } }),
    { code: "fixture-required" },
  );
  assert.throws(
    () =>
      createFixtureAdapter(
        createRegistry([{ ...chosen, fixture: false }]),
        networkSpec,
        kernelUnits,
      ),
    { code: "intent-mismatch" },
  );
});
test("AC-07 deterministic preparation supports both domains and preserves refusal", () => {
  for (const [spec, revision] of [
    [networkSpec, graph()],
    [timerSpec, duration],
  ]) {
    const a = adapter(spec);
    const first = a.prepare(revision, options);
    const second = a.prepare(revision, options);
    assert.equal(first.ok, true);
    assert.deepEqual(first.request, second.request);
    assert.deepEqual(first.executeFixture(), second.executeFixture());
    assert.deepEqual(a.describe(), manifest(spec.binding));
    assert.equal(first.executeFixture().envelope.metadata.fixture, true);
  }
  const bad = adapter().prepare(duration, options);
  assert.equal(bad.ok, false);
  assert.equal("executeFixture" in bad, false);
  const scalarResult = adapter(timerSpec)
    .prepare(duration, options)
    .executeFixture().envelope.results[0];
  assert.deepEqual(scalarResult.values, [2.5]);
  assert.equal("elementIds" in scalarResult, false);
});
test("AC-07 stable IDs survive reordering and label edits, Float64 values are copied", () => {
  const input = graph();
  input.payload.nodes.reverse();
  input.editorMetadata = { labels: { a: "new label" } };
  const job = adapter().prepare(input, options);
  assert.deepEqual(job.layouts[0].elementIds, ["b", "a"]);
  const native = networkSpec.execute(job.request);
  const report = job.map(native);
  native.results[0].values.fill(7);
  const row = report.envelope.results[0];
  assert.deepEqual(row.values, [precise, -0]);
  assert.deepEqual(row.elementIds, ["b", "a"]);
  assert.ok(Object.isFrozen(row.values));
  assert.deepEqual(prepare().executeFixture().envelope.results[0].values, [
    -0,
    precise,
  ]);
});
test("AC-07 malformed mappings fail during preparation", () => {
  const spec = networkSpec.results[0];
  for (const ordered of [["a", "a"], ["a"], ["a", "ab"]]) {
    const a = adapter({
      ...networkSpec,
      results: [
        { ...spec, elements: () => ({ expected: ["a", "b"], ordered }) },
      ],
    });
    assert.throws(() => a.prepare(graph(), options), {
      code: "invalid-element-map",
    });
  }
  assert.throws(() => adapter({ ...networkSpec, results: [spec, spec] }), {
    code: "invalid-declaration",
  });
});
test("AC-07 stale identity, wrong columns, display samples and invalid vectors fail closed", () => {
  const job = prepare(),
    out = networkSpec.execute(job.request);
  for (const patch of [
    { requestId: "q2" },
    { revisionId: "r2" },
    { engineId: "other" },
    { engineVersion: "0.2.0" },
    { contractVersion: 9 },
    { results: [] },
    { status: "running" },
  ])
    assert.throws(() => job.map({ ...out, ...patch }), ContractError);
  for (const patch of [
    { key: "x" },
    { quantity: "time" },
    { unit: "km" },
    { representation: "sample" },
    { elementIds: undefined },
    { elementIds: ["b", "a"] },
    { elementIds: ["a", "a"] },
    { values: new Float32Array(2) },
    { values: new Float64Array(1) },
    { values: new Float64Array([NaN, 1]) },
  ]) {
    assert.throws(
      () => job.map({ ...out, results: [{ ...out.results[0], ...patch }] }),
      ContractError,
    );
  }
});
const diagnostic = {
  kind: "Diagnostic",
  schemaVersion: 1,
  code: "native",
  nativeCode: "SYN-01",
  nativeData: { residual: 0.25, tag: "synthetic" },
  message: "Synthetic diagnostic",
  pointer: "",
  source: "fixture",
  blocking: false,
  severity: "warning",
};
test("AC-08 preserve preparation and native warnings independently", () => {
  const job = adapter(timerSpec).prepare(
    { ...duration, payload: { duration: 101000 } },
    options,
  );
  const out = timerSpec.execute(job.request);
  const report = job.map({ ...out, diagnostics: [diagnostic] });
  assert.deepEqual(report.record.diagnostics, [...job.diagnostics, diagnostic]);
  assert.equal(report.record.usability, "usable");
});
test("AC-08 nonconvergence, refusal and blocking diagnostics withhold results", () => {
  const job = prepare(),
    out = networkSpec.execute(job.request);
  for (const patch of [
    { status: "failed", results: [] },
    { status: "not-converged" },
    { diagnostics: [{ ...diagnostic, blocking: true }] },
    { diagnostics: [{ ...diagnostic, severity: "error" }] },
  ]) {
    const report = job.map({ ...out, ...patch });
    assert.equal(report.record.usability, "unusable");
    assert.equal(report.envelope, undefined);
    assert.equal(report.record.status, patch.status ?? "completed");
    if (patch.status === "not-converged")
      assert.throws(
        () =>
          parseRecord("RunRecord", { ...report.record, usability: "usable" }),
        { code: "nonconverged-usability" },
      );
  }
});
test("AC-09 synthetic evidence retains its qualifications through mapping", () => {
  const descriptor = manifest(scalar);
  const ref = {
    schemaVersion: 1,
    engineId: scalar.engineId,
    engineVersion: scalar.engineVersion,
    contractVersion: 2,
    kind: "physical",
    source: "synthetic only",
    target: "application",
    scope: "example",
    phenomenon: "time",
    dataset: "mock",
    conditions: "fixed",
    validatedRange: "1-2 s",
    measurementUncertainty: "0.1 s",
    criteria: "example",
    metrics: "difference",
    results: "synthetic",
    limitations: "No measured data",
  };
  const local = createRegistry([
    { ...descriptor, evidence: [ref], physicalValidation: "referenced" },
  ]);
  const report = createFixtureAdapter(local, timerSpec, kernelUnits)
    .prepare(duration, options)
    .executeFixture();
  for (const item of [report.record, report.envelope]) {
    assert.deepEqual(item.evidence, [ref]);
    assert.equal(item.physicalValidation, "referenced");
  }
  assert.equal(report.record.environment.fixture, true);
  assert.equal(report.envelope.metadata.schemaSource, descriptor.schemaSource);
});
test("AC-07 each declared column has its own bidirectional index", () => {
  const edge = {
    key: "distance",
    unit: "m",
    quantity: "length",
    elements: (r, q) => ({
      expected: r.payload.edges.map((e) => e.id),
      ordered: q.projectedModel.edges.map((e) => e.id),
    }),
  };
  const job = adapter({
    ...networkSpec,
    results: [...networkSpec.results, edge],
  }).prepare(graph(), options);
  assert.equal(job.nativeIndex("distance", "ab"), 0);
  assert.equal(job.nativeIndex("position", "b"), 1);
  assert.throws(() => job.nativeIndex("position", "ab"), ContractError);
  const out = networkSpec.execute(job.request);
  const second = {
    key: "distance",
    unit: "m",
    quantity: "length",
    representation: "full-precision",
    elementIds: ["ab"],
    values: new Float64Array([7]),
  };
  const mapped = job.map({ ...out, results: [second, ...out.results] });
  assert.deepEqual(
    mapped.envelope.results.map((r) => r.key),
    ["position", "distance"],
  );
  assert.throws(
    () => job.map({ ...out, results: [second, second] }),
    ContractError,
  );
});
