import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

test("ARCH-01 built workspace entries load through public exports", async () => {
  await import("@platform/contracts");
  await import("@platform/core");
  await assert.rejects(import("@platform/contracts/src/index.js"), {
    code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
  });
});

test("ARCH-01 enforce direction, portability and cycle rules", () => {
  const cwd = mkdtempSync(resolve(".boundary-"));
  try {
    for (const name of ["contracts", "core"])
      mkdirSync(join(cwd, "packages", name, "src"), { recursive: true });
    const put = (file, source) =>
      writeFileSync(join(cwd, "packages", file), source);
    put("contracts/src/index.ts", 'import "../../core/src/index.ts";');
    put(
      "core/src/index.ts",
      'import "node:fs"; import "../../contracts/src/index.ts";',
    );
    const result = spawnSync(
      "depcruise",
      [
        "--config",
        resolve(".dependency-cruiser.cjs"),
        "--output-type",
        "json",
        "packages",
      ],
      { cwd, encoding: "utf8" },
    );
    assert.ifError(result.error);
    const violations = JSON.parse(result.stdout).summary.violations;
    assert.ok(
      violations.some(
        (v) => v.rule.name === "portable-core" && v.to.includes("fs"),
      ),
      result.stdout,
    );
    assert.ok(
      violations.some(
        (v) =>
          v.rule.name === "portable-core" && v.to.includes("contracts/src"),
      ),
      result.stdout,
    );
    const names = violations.map((v) => v.rule.name);
    for (const name of ["contracts-isolated", "portable-core", "no-cycles"])
      assert.ok(names.includes(name), result.stdout);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
