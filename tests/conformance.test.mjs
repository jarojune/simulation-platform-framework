import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createFixtureAdapter,
  createRegistry,
  parseRecord,
  revisionLine,
} from "@platform/core";
import { kernelUnits } from "./fixtures/domains.mjs";
import { manifest, networkSpec, timerSpec } from "./fixtures/adapters.mjs";
import { duration, graph } from "./fixtures/revisions.mjs";

const scenarios = [
  {
    spec: timerSpec,
    source: () => ({ ...duration, payload: { duration: 101000 } }),
    key: "elapsed",
    values: [2.5],
    unit: "s",
    warnings: ["TIME_LIMIT"],
  },
  {
    spec: networkSpec,
    source: graph,
    key: "position",
    values: [-0, 1 + Number.EPSILON],
    unit: "m",
    warnings: [],
  },
];
for (const { spec, source, key, values, unit, warnings } of scenarios) {
  const id = spec.binding.engineId;
  test(
    "AC-04 AC-06 AC-07 | MOD-01 ENG-01 RUN-01 RES-01 | " +
      id +
      " revision to result",
    () => {
      const descriptor = manifest(spec.binding);
      const registry = createRegistry([descriptor]);
      const adapter = createFixtureAdapter(registry, spec, kernelUnits);
      const { kind, schemaVersion, revisionId, ...draft } = source();
      assert.equal(kind, "ModelRevision");
      assert.equal(schemaVersion, 1);
      let n = 0;
      const revise = revisionLine(() => revisionId + ++n);
      const first = revise(draft);
      const second = revise({ ...draft, editorMetadata: { label: "renamed" } });
      const prepare = (revision) =>
        adapter.prepare(revision, {
          requestId: "q-" + revision.revisionId,
          seed: 7,
        });
      const a = prepare(first),
        b = prepare(second);
      assert.ok(a.ok && b.ok);
      assert.equal(second.parentRevisionId, first.revisionId);
      assert.deepEqual(a.request.parameters, b.request.parameters);
      assert.deepEqual(a.request.projectedModel, b.request.projectedModel);
      assert.throws(() => b.map(spec.execute(a.request)), {
        code: "stale-output",
      });
      assert.equal("editorMetadata" in b.request, false);
      const report = b.executeFixture();
      assert.deepEqual(report, prepare(second).executeFixture());
      assert.deepEqual(report.record.request, b.request);
      assert.deepEqual(
        report.record.diagnostics.map((d) => d.nativeCode),
        warnings,
      );
      assert.equal(report.record.environment.fixture, true);
      const envelope = report.envelope;
      assert.equal(envelope.revisionId, second.revisionId);
      assert.equal(envelope.requestId, b.request.requestId);
      assert.equal(envelope.metadata.schemaSource, descriptor.schemaSource);
      assert.equal(envelope.results[0].key, key);
      assert.equal(envelope.results[0].unit, unit);
      assert.deepEqual(envelope.results[0].values, values);
      assert.deepEqual(parseRecord("ResultEnvelope", envelope), envelope);
      assert.equal(envelope.physicalValidation, "not-established");
      assert.deepEqual(envelope.evidence, []);
    },
  );
  test(
    "AC-08 | VAL-02 | " + id + " preserves failure and ledger diagnostics",
    () => {
      const adapter = createFixtureAdapter(
        createRegistry([manifest(spec.binding)]),
        spec,
        kernelUnits,
      );
      const job = adapter.prepare(source(), { requestId: "q", seed: 0 });
      const native = spec.execute(job.request);
      const issue = {
        kind: "Diagnostic",
        schemaVersion: 1,
        code: "fixture.solver",
        severity: "error",
        blocking: true,
        source: "fixture",
        pointer: "",
        nativeCode: "NO_CONVERGENCE",
        nativeData: { ledger: { residual: 0.25, iterations: 4 } },
        message: "Synthetic stop",
      };
      const result = job.map({
        ...native,
        status: "not-converged",
        diagnostics: [issue],
      });
      assert.equal(result.envelope, undefined);
      assert.equal(result.record.usability, "unusable");
      assert.deepEqual(result.record.diagnostics, [...job.diagnostics, issue]);
      issue.nativeData.ledger.residual = 0;
      assert.equal(
        result.record.diagnostics.at(-1).nativeData.ledger.residual,
        0.25,
      );
    },
  );
}

test("AC-09 | ENG-01 PROV-01 VAL-03 | preserve separate evidence scopes", () => {
  const d = manifest(timerSpec.binding);
  const common = {
    schemaVersion: 1,
    engineId: d.engineId,
    engineVersion: d.engineVersion,
    contractVersion: d.contractVersion,
    scope: "synthetic timer",
    source: "synthetic:case",
    limitations: "Illustrative only",
  };
  const physical = {
    ...common,
    kind: "physical",
    phenomenon: "time",
    dataset: "mock",
    conditions: "fixed",
    validatedRange: "1-2 s",
    measurementUncertainty: "0.1 s",
    criteria: "example threshold",
    metrics: "difference",
    results: "synthetic",
  };
  const evidence = [
    { ...common, kind: "integration" },
    { ...common, kind: "numerical" },
    { ...physical, target: "engine" },
    { ...physical, target: "application", scope: "mock application" },
  ];
  const local = createRegistry([
    { ...d, evidence, physicalValidation: "referenced" },
  ]);
  const job = createFixtureAdapter(local, timerSpec, kernelUnits).prepare(
    duration,
    { requestId: "q", seed: 0 },
  );
  const { record, envelope } = job.executeFixture();
  for (const item of [job.descriptor, record, envelope])
    assert.deepEqual(item.evidence, evidence);
  assert.equal(job.descriptor.platformTested, false);
  assert.throws(
    () =>
      createRegistry([
        {
          ...d,
          evidence: evidence.slice(0, 2),
          physicalValidation: "referenced",
        },
      ]),
    { code: "physical-evidence" },
  );
});

test("AC-10 | findings cover every approved criterion and requirement", () => {
  const read = (path) =>
    readFileSync(new URL("../docs/" + path, import.meta.url), "utf8");
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((line) => line.startsWith("| AC-"))
      .map((line) => line.split("|").map((cell) => cell.trim()));
  const plan = rows("phase-f1-plan.md");
  const review = rows("review/f1-findings.md");
  assert.equal(plan.length, 10);
  assert.deepEqual(
    review.map((row) => [row[1], row[2]]),
    plan.map((row) => [row[1], row[3]]),
  );
  for (const row of review)
    assert.match(row[3], /\]\(\.\.\/\.\.\/tests\/[^)]+\.test\.mjs\)/);
  assert.ok(read("review/f1-future-priorities.md").trim().length);
});
