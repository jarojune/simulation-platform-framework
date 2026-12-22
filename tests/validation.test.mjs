import test from "node:test";
import assert from "node:assert/strict";
import { createPreparer, converter } from "@platform/core";
import { network, scalar, kernelUnits } from "./fixtures/domains.mjs";

const prepare = createPreparer([network, scalar], kernelUnits);
const options = { requestId: "q", seed: 42 };
function descriptor(b) {
  return {
    kind: "EngineDescriptor",
    schemaVersion: 1,
    engineId: b.engineId,
    engineVersion: b.engineVersion,
    contractVersion: b.contractVersion,
    fixture: true,
    platformTested: false,
    capabilities: [b.capability],
    manifestSource: "synthetic",
    schemaSource: "synthetic",
    physicalValidation: "not-established",
    evidence: [],
  };
}
const timer = descriptor(scalar),
  model = descriptor(network);
const duration = {
  kind: "ModelRevision",
  schemaVersion: 1,
  projectId: "p",
  revisionId: "r",
  domainSchemaId: scalar.domainSchemaId,
  domainSchemaVersion: 1,
  units: { duration: "ms" },
  payload: { duration: 1250 },
  assumptions: ["constant rate"],
  componentIds: [],
  editorMetadata: { secretLabel: "editor only" },
};
function graph() {
  return {
    ...duration,
    domainSchemaId: network.domainSchemaId,
    units: { length: "km" },
    payload: {
      nodes: [{ id: "a" }, { id: "b" }],
      edges: [{ id: "ab", from: "a", to: "b", length: 1.25 }],
    },
    assumptions: ["fixed geometry"],
    componentIds: ["a", "b", "ab"],
  };
}
function refused(out, code) {
  assert.equal(out.ok, false);
  assert.equal("request" in out, false);
  assert.ok(out.diagnostics.some((d) => d.blocking || d.severity === "error"));
  if (code) assert.equal(out.diagnostics[0].code, code);
  return out.diagnostics[0];
}
test("AC-05 scalar projection keeps display state outside the prepared request", () => {
  const out = prepare(duration, timer, options);
  assert.ok(out.ok);
  assert.equal(out.request.parameters.duration, 1.25);
  assert.deepEqual(out.revision, duration);
  assert.equal("projectedModel" in out.request, false);
  for (const key of ["editorMetadata", "units", "assumptions", "payload"])
    assert.equal(key in out.request, false);
  assert.equal(out.request.seed, 42);
  assert.equal(out.request.revisionId, "r");
  assert.deepEqual(out, prepare(duration, timer, options));
});
test("AC-04 network projection follows stable IDs after reordering and isolates mutations", () => {
  const input = graph();
  input.payload.nodes.reverse();
  const out = prepare(input, model, options);
  assert.ok(out.ok);
  input.payload.edges[0].length = 9;
  assert.deepEqual(out.request.projectedModel, {
    nodeIds: ["b", "a"],
    edges: [{ id: "ab", from: 1, to: 0, length: 1250 }],
  });
  assert.equal(out.revision.payload.edges[0].length, 1.25);
  assert.ok(Object.isFrozen(out.request.projectedModel.edges[0]));
  assert.ok(Object.isFrozen(out.diagnostics));
});
test("AC-05 conversions enforce dimensions, supported symbols and finite results", () => {
  const convert = converter(kernelUnits);
  assert.ok(Math.abs(convert(3, "ft", "m", "") - 0.9144) <= 1e-12);
  assert.ok(Math.abs(convert(123, "cm", "m", "") - 1.23) <= 1e-12);
  for (const [v, u, code] of [
    [1, "s", "dimension-mismatch"],
    [1, "?", "unsupported-unit"],
    [1, "°C", "unsupported-unit"],
    [Number.MAX_VALUE, "km", "conversion-overflow"],
    ["1", "m", "invalid-number"],
    [Infinity, "m", "non-json"],
    [NaN, "m", "non-json"],
  ]) {
    const input = graph();
    input.payload.edges[0].length = v;
    input.units.length = u;
    const d = refused(prepare(input, model, options), code);
    assert.equal(d.pointer, "/payload/edges/0/length");
  }
});
test("AC-05 invalid topology and references stop before conversion", () => {
  const never = createPreparer([network], () =>
    assert.fail("unexpected conversion"),
  );
  for (const [change, code] of [
    [(r) => (r.payload.edges[0].to = "a"), "self-loop"],
    [(r) => (r.payload.edges[0].from = "missing"), "dangling-id"],
    [(r) => (r.payload.nodes[0].id = "b"), "duplicate-id"],
    [(r) => r.componentIds.pop(), "component-mismatch"],
    [(r) => r.componentIds.push("a"), "schema.uniqueItems"],
    [
      (r) => {
        r.payload.nodes.push({ id: "c" });
        r.componentIds.push("c");
      },
      "disconnected",
    ],
    [(r) => delete r.payload.edges[0].length, "network-schema"],
    [(r) => (r.payload.nodes = null), "network-schema"],
  ]) {
    const input = graph();
    change(input);
    refused(never(input, model, options), code);
  }
});
test("AC-05 exact schema and engine binding, explicit inputs and declared capabilities", () => {
  assert.throws(() => createPreparer([scalar, scalar], kernelUnits), {
    code: "duplicate-binding",
  });
  for (const [patch, code] of [
    [{ domainSchemaId: "other" }, "unsupported-domain"],
    [{ domainSchemaVersion: 2 }, "unsupported-domain"],
    [{ schemaVersion: 2 }, "unsupported-version"],
    [{ assumptions: [] }, "missing-assumption"],
    [{ payload: {} }, "duration-schema"],
    [{ units: {} }, "duration-schema"],
    [{ payload: { duration: 0 } }, "duration-range"],
  ])
    refused(prepare({ ...duration, ...patch }, timer, options), code);
  for (const patch of [
    { engineVersion: "0.2.0" },
    { contractVersion: 3 },
    { fixture: false },
  ])
    refused(
      prepare(duration, { ...timer, ...patch }, options),
      "unsupported-binding",
    );
  refused(
    prepare(duration, { ...timer, capabilities: [] }, options),
    "missing-capability",
  );
  refused(prepare(duration, timer, { requestId: "q" }));
});
test("AC-08 preserve envelope warning and native details without clamping", () => {
  const run = (durationMs) =>
    prepare({ ...duration, payload: { duration: durationMs } }, timer, options);
  assert.deepEqual(run(100000).diagnostics, []);
  const out = run(101000);
  assert.ok(out.ok);
  assert.equal(out.request.parameters.duration, 101);
  const [warning] = out.diagnostics;
  assert.equal(warning.blocking, false);
  assert.equal(warning.severity, "warning");
  assert.equal(warning.nativeCode, "TIME_LIMIT");
  assert.deepEqual(warning.nativeData, { upper: 100 });
  assert.equal(warning.value, 101);
  assert.equal(warning.unit, "s");
  refused(run(1001000), "duration-range");
  const input = graph();
  input.payload.edges[0].length = 11;
  assert.equal(
    refused(prepare(input, model, options), "unsupported-length").elementId,
    "ab",
  );
});
test("AC-08 disclose absent envelope coverage and preserve earlier warnings on failure", () => {
  const partial = createPreparer(
    [{ ...scalar, checkEnvelope: undefined }],
    kernelUnits,
  );
  const out = partial(duration, timer, options);
  assert.ok(out.ok);
  assert.equal(out.diagnostics[0].code, "envelope-unchecked");
  const warnThenFail = createPreparer(
    [{ ...scalar, validate: () => out.diagnostics }],
    kernelUnits,
  );
  const failed = warnThenFail(
    { ...duration, units: { duration: "m" } },
    timer,
    options,
  );
  assert.equal(failed.ok, false);
  assert.deepEqual(
    failed.diagnostics.map((d) => d.code),
    ["envelope-unchecked", "dimension-mismatch"],
  );
});

test("AC-05 unit declaration validation precedes numeric conversion", () => {
  const input = graph();
  input.units.length = "";
  const d = refused(prepare(input, model, options), "schema.pattern");
  assert.equal(d.pointer, "/units/length");
  assert.throws(() => converter(kernelUnits)(1, undefined, "m", "/length"), {
    code: "missing-unit",
    pointer: "/length",
  });
});
test("AC-08 blocking warnings and errors stop preparation before projection", () => {
  for (const [severity, blocking] of [
    ["warning", true],
    ["error", false],
  ]) {
    const d = {
      kind: "Diagnostic",
      schemaVersion: 1,
      code: "purpose",
      source: "fixture",
      severity,
      blocking,
      pointer: "",
      message: "Unsupported use",
    };
    const check = createPreparer(
      [
        {
          ...scalar,
          validate: () => [d],
          project: () => assert.fail("projection after refusal"),
        },
      ],
      kernelUnits,
    );
    assert.deepEqual(refused(check(duration, timer, options)), d);
  }
});
