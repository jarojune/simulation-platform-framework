import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { direct } from "./integration/direct.mjs";
import { revision } from "./integration/model.mjs";
import { prepareThermalPair, thermalBuild } from "@platform/native";
import { createExecutor, openRunStore } from "@platform/browser";
import { integrity } from "../packages/browser/dist/integrity.js";
const read = (path) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("F2-AC01 | installed engine identities, package notices and recorded integrity match frozen pins", () => {
  const lock = read("pnpm-lock.yaml");
  const pinned = JSON.parse(read("package.json")).devDependencies;
  const deps = JSON.parse(read("packages/native/package.json")).dependencies;
  assert.equal(Object.keys(integrity).length, 3);
  for (const name of [
    "@simengr/kernel",
    "@simengr/runtime",
    "@simengr/thermal-network",
    "esbuild",
    "playwright",
  ]) {
    const path = "node_modules/" + name + "/";
    const pkg = JSON.parse(read(path + "package.json"));
    assert.equal(pkg.version, pinned[name]);
    assert.equal(pkg.license, name === "playwright" ? "Apache-2.0" : "MIT");
    assert.ok(
      read(path + (name === "esbuild" ? "LICENSE.md" : "LICENSE")).length > 500,
    );
    if (name === "playwright") assert.match(read(path + "NOTICE"), /Microsoft/);
    if (name.startsWith("@simengr/")) {
      assert.equal(pkg.version, deps[name]);
      const id = name + "@" + pkg.version;
      assert.match(integrity[id], /^sha512-/);
      assert.ok(
        lock.includes(
          "'" + id + "':\n    resolution: {integrity: " + integrity[id] + "}",
        ),
      );
    }
  }
  assert.equal(pinned["@simengr/kernel"], thermalBuild.kernelVersion);
  assert.equal(pinned["@simengr/runtime"], thermalBuild.runtimeVersion);
  assert.equal(typeof createExecutor, "function");
  assert.equal(typeof openRunStore, "function");
});

test("F2-AC02/03 | resolve the production T1 configuration without defaults or editor state", () => {
  const model = structuredClone(revision);
  const resolved = prepareThermalPair(model, "closeout");
  assert.equal(resolved.ok, true);
  const { descriptor, request } = resolved;
  const native = JSON.parse(direct(revision.payload).nativeRecord);
  assert.equal(descriptor.fixture, false);
  assert.equal(descriptor.engineId, native.engine);
  assert.equal(descriptor.engineVersion, native.version);
  assert.equal(descriptor.contractVersion, 2);
  assert.equal(native.contract, thermalBuild.nativeContract);
  assert.deepEqual(descriptor.capabilities, ["tick"]);
  assert.deepEqual(request.approvedActions, []);
  assert.deepEqual(native.events, []);
  assert.equal(native.seed, request.seed);
  model.payload.TA = 400;
  assert.deepEqual(request.parameters, native.params);
  assert.ok(Object.isFrozen(resolved.revision.payload));
  assert.equal(Object.hasOwn(request, "editorMetadata"), false);
  for (const key of Object.keys(model.payload)) {
    const invalid = structuredClone(revision);
    delete invalid.payload[key];
    assert.equal(prepareThermalPair(invalid, "missing-" + key).ok, false);
  }
});

test("F2-AC10 | map each gate to the plan requirements and executable evidence", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((line) => line.startsWith("| F2-AC"))
      .map((line) => line.split("|").map((x) => x.trim()));
  const plan = rows("docs/phase-f2-plan.md"),
    review = rows("docs/review/f2-findings.md");
  assert.equal(plan.length, 10);
  assert.equal(new Set(plan.map((row) => row[1])).size, 10);
  assert.deepEqual(
    review.map((r) => r.slice(1, 3)),
    plan.map((r) => r.slice(1, 3)),
  );
  for (const row of review) {
    assert.match(row[3], /\]\(\.\.\/\.\.\/tests\/[\w./-]+\.mjs\)/);
    assert.ok(row[4].length > 25);
  }
  assert.ok(read("docs/review/f2-future-priorities.md").includes("F3"));
});
