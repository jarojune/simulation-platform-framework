import { firstDifference } from "@platform/core";
import { replayThermalPair } from "@platform/native";
import baselineRecord from "./integration/t1.json" with { type: "json" };
import test from "node:test";
import assert from "node:assert/strict";
import { thermalNetwork } from "@simengr/thermal-network";
import { parseRunRecord, replay } from "@simengr/runtime";
import {
  prepareThermalPair,
  runThermalPair,
  thermalBuild,
} from "@platform/native";
import { direct } from "./integration/direct.mjs";
import { params, revision } from "./integration/model.mjs";
const approve = {
  async authorize(intent) {
    assert.ok(Object.isFrozen(intent.request.parameters));
    return { intent, grant: Symbol(), approvalRef: "test" };
  },
};
function make(model = revision, attemptId = "a") {
  const prepared = prepareThermalPair(model, "q-" + attemptId);
  assert.ok(prepared.ok, JSON.stringify(prepared.diagnostics));
  return {
    kind: "ExecutionIntent",
    schemaVersion: 1,
    attemptId,
    request: prepared.request,
    ...thermalBuild,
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
}
const units = {
  t: "s",
  TA: "K",
  TB: "K",
  TC: "K",
  Tf: "K",
  QAB: "J",
  QBC: "J",
  QAC: "J",
  flowAB: "W",
  flowBC: "W",
  flowAC: "W",
  dSA: "J/K",
  dSB: "J/K",
  dSC: "J/K",
  dS: "J/K",
  Sdot: "W/K",
  dU: "J",
  layout: "1",
  thermoAt: "1",
};
async function compare(model, attemptId) {
  const expected = direct(model.payload);
  const run = await runThermalPair(make(model, attemptId), approve);
  assert.equal(run.status, "completed");
  assert.equal(run.descriptor.fixture, false);
  assert.equal(run.result.physicalValidation, "not-established");
  assert.deepEqual(run.diagnostics, []);
  assert.equal(run.result.metadata.dt, expected.dt);
  assert.deepEqual(
    run.result.metadata.ledgers,
    thermalNetwork.manifest.ledgers,
  );
  assert.deepEqual(
    Object.fromEntries(run.result.results.map((r) => [r.key, r.unit])),
    units,
  );
  assert.equal(run.frames.length, 10);
  let last = { ...model.payload, t: 0 };
  for (const [i, { stepMs, ...frame }] of run.frames.entries()) {
    const { stepMs: elapsed, ...baseline } = expected.frames[i];
    assert.ok(stepMs >= 0 && elapsed >= 0);
    assert.deepEqual(frame, baseline);
    assert.deepEqual(frame.params, model.payload);
    const o = frame.obs;
    assert.ok(o.t > last.t && o.TA < last.TA && o.TB > last.TB);
    assert.equal(o.TC, 300);
    assert.ok(
      Math.abs(o.dU) <= thermalNetwork.manifest.ledgers[0].tolerance.bound,
    );
    for (const row of run.result.results) {
      assert.ok(Number.isFinite(row.values[i]));
      assert.equal(
        row.values[i],
        baseline.obs[row.key],
        row.key + " at step " + frame.step,
      );
    }
    last = o;
  }
  assert.equal(run.nativeRecord, expected.nativeRecord);
  return run;
}
test("T1 matches ten direct frames and all native checkpoints", async () => {
  const run = await compare(revision, "original");
  const record = parseRunRecord(run.nativeRecord);
  assert.deepEqual(JSON.parse(run.nativeRecord), baselineRecord);
  for (const [i, frame] of run.frames.entries())
    assert.deepEqual(frame.obs, record.checkpoints[i + 1].obs);
  assert.equal(record.format, "simengr-run/1");
  assert.equal(record.engine, run.descriptor.engineId);
  assert.equal(record.version, run.descriptor.engineVersion);
  assert.equal(record.contract, "2");
  assert.deepEqual(
    record.checkpoints.map((c) => c.step),
    Array.from({ length: 11 }, (_, i) => i * 10),
  );
  const result = replay(thermalNetwork, record);
  assert.ok(result.matched);
  assert.equal(result.compared, 11);
  const altered = JSON.parse(run.nativeRecord);
  altered.checkpoints[5].obs.TA += 1;
  const mismatch = replay(thermalNetwork, altered).difference;
  assert.equal(mismatch.step, 50);
  assert.equal(mismatch.key, "TA");
});
test("UI ordering is inert and a new revision changes the trace", async () => {
  const reordered = await compare(
    { ...revision, editorMetadata: { order: ["C", "B", "A"] } },
    "reordered",
  );
  assert.equal(reordered.nativeRecord, direct(params).nativeRecord);
  const changed = await compare(
    { ...revision, revisionId: "r2", payload: { ...params, TA: 370 } },
    "changed",
  );
  assert.notEqual(changed.frames[0].obs.TA, reordered.frames[0].obs.TA);
});
test("reject clamping, defaults, unknown fields and unsupported policies before approval", async () => {
  const input = make();
  const host = {
    authorize() {
      assert.fail("unexpected approval");
    },
  };
  for (const patch of [
    { TA: 1001 },
    { G: 0 },
    { layout: 1 },
    { extra: 1 },
    { TA: "360" },
    { CC: undefined },
  ]) {
    const parameters = { ...params, ...patch };
    if (parameters.CC === undefined) delete parameters.CC;
    await assert.rejects(
      runThermalPair(
        { ...input, request: { ...input.request, parameters } },
        host,
      ),
      /parameter/,
    );
  }
  for (const patch of [
    { adapterBuild: "other" },
    { manifestDigest: "0".repeat(64) },
    { runtimeVersion: "0.2.0" },
    { limits: { ...input.limits, steps: 200 } },
    { request: { ...input.request, settings: { dt: 1 } } },
    { request: { ...input.request, engineVersion: "0.1.2" } },
  ])
    await assert.rejects(runThermalPair({ ...input, ...patch }, host), {
      name: "Error",
    });
  assert.equal(
    prepareThermalPair(
      { ...revision, units: { ...revision.units, TA: "degC" } },
      "q",
    ).ok,
    false,
  );
});
test("deny missing or substituted approvals", async () => {
  for (const authorization of [
    null,
    { intent: make(), grant: Symbol(), approvalRef: "stale" },
  ])
    await assert.rejects(
      runThermalPair(make(), { authorize: async () => authorization }),
      /approval-required/,
    );
});

test("exact comparison retains signed zero, diagnostic order and key identity", () => {
  assert.deepEqual(firstDifference({ a: 1, b: -0 }, { b: 0, a: 1 }), {
    field: "/b",
    expected: -0,
    actual: 0,
  });
  assert.equal(firstDifference({ a: 1, b: 2 }, { b: 2, a: 1 }), null);
  assert.equal(
    firstDifference({ diagnostics: ["a", "b"] }, { diagnostics: ["b", "a"] })
      .field,
    "/diagnostics/0",
  );
  assert.equal(firstDifference({ x: null }, {}).field, "/x");
});
test("fixed T1 replay refuses wrong identities, formats, starts and checkpoint schedules", () => {
  const raw = direct(params).nativeRecord;
  const record = JSON.parse(raw);
  assert.equal(replayThermalPair(raw, raw).compared, 11);
  for (const patch of [
    { engine: "unknown" },
    { version: "0.2.0" },
    { contract: "3" },
    { format: "simengr-run/2" },
    { steps: 0 },
    { steps: 101 },
    { every: 20 },
    { start: {} },
    { seed: 2 },
    { events: [{ type: "reset", step: 10, seed: 2 }] },
    { checkpoints: record.checkpoints.slice(1) },
    { params: { ...params, TA: 365 } },
  ]) {
    assert.throws(() =>
      replayThermalPair(JSON.stringify({ ...record, ...patch }), raw),
    );
  }
});
