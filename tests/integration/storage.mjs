/* global atob,btoa,window, Worker, TextDecoder, TextEncoder, IDBObjectStore, crypto, DOMException */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { build } from "esbuild";
import { revision } from "./model.mjs";

async function script(contents) {
  return (
    await build({
      stdin: { contents, resolveDir: process.cwd() },
      platform: "browser",
      bundle: true,
      write: false,
    })
  ).outputFiles[0].text;
}
test("IndexedDB and portable T1 attempts", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "f24-"));
  const origin = "https://storage.invalid/";
  const scripts = {
    "host.js": await script(
      "import {createExecutor,openRunStore} from '@platform/browser';import {canonical} from './packages/browser/dist/json.js';Object.assign(window,{createExecutor,openRunStore,canonical})",
    ),
    "worker.js": await script("import '@platform/browser/worker'"),
  };
  let context;
  async function open(profile) {
    await context?.close();
    context = await chromium.launchPersistentContext(join(dir, profile), {
      headless: true,
      executablePath: process.env.CHROMIUM_PATH || undefined,
    });
    const page = await context.newPage();
    await page.route(origin + "**", (route) => {
      const path = route.request().url().slice(origin.length);
      if (path && !Object.hasOwn(scripts, path)) return route.abort();
      return route.fulfill({
        contentType: path ? "text/javascript" : "text/html",
        body: path ? scripts[path] : '<script src="/host.js"></script>',
        headers: {
          "Content-Security-Policy":
            "default-src 'none'; script-src 'self'; worker-src 'self'",
        },
      });
    });
    await page.goto(origin);
    await page.evaluate(async (model) => {
      model.editorMetadata.offset = -0;
      model.parentRevisionId = "previous";
      window.model = model;
      window.exec = window.createExecutor(
        () => new Worker("/worker.js"),
        async () => "approval",
      );
      window.db = await window.openRunStore();
      window.readText = async () =>
        new TextDecoder().decode(await window.db.exportBundle("a"));
    }, revision);
    return page;
  }
  try {
    let page = await open("source");
    const wire = await page.evaluate(async () => {
      const { db, model, exec } = window;
      const root = {
        ...model,
        revisionId: "previous",
        componentIds: ["A", "B", "C", "removed"],
      };
      delete root.parentRevisionId;
      await db.saveRevision(root);
      const ticket = await exec.approve(model, "q", "a");
      await db.run(exec, ticket);
      return window.readText();
    });
    await t.test(
      "completed native bytes, package provenance and signed zero",
      async () => {
        const data = JSON.parse(wire).payload;
        assert.deepEqual(data.bundle.retiredIds, ["removed"]);
        assert.ok(Object.is(data.bundle.revision.editorMetadata.offset, -0));
        assert.equal(data.bundle.result.results.length, 19);
        assert.equal(data.bundle.events.length, 12);
        assert.equal(data.bundle.record.physicalValidation, "not-established");
        assert.equal(
          Object.keys(data.bundle.record.environment.integrity).length,
          3,
        );
      },
    );
    await t.test(
      "live ownership, duplicate IDs and an abandoned progress journal",
      async () => {
        await page.evaluate(async () => {
          const { db, exec, model } = window;
          const ticket = await exec.approve(model, "q2", "orphan");
          await db.create(ticket.intent, ticket.approvalRef, ticket.preview);
          const base = {
            kind: "JobEvent",
            schemaVersion: 1,
            attemptId: "orphan",
            diagnostics: [],
          };
          await db.append({
            ...base,
            state: "queued",
            steps: 0,
            sequence: 0,
            simulatedSeconds: 0,
            elapsedMs: 0,
          });
          await db.append({
            ...base,
            state: "running",
            steps: 10,
            sequence: 1,
            simulatedSeconds: 0.1,
            elapsedMs: 8,
          });
          const second = await window.openRunStore();
          if (await second.read("orphan"))
            throw Error("live writer interrupted");
          try {
            await second.create(ticket.intent, "other", ticket.preview);
            throw Error("missing conflict");
          } catch (e) {
            if (e.message !== "active-writer") throw e;
          }
          second.close();
          const other = window.createExecutor(
            () => new Worker("/worker.js"),
            async () => "different",
          );
          await db.run(other, await other.approve(model, "again", "a")).then(
            () => {
              throw Error("duplicate");
            },
            (e) => {
              if (e.message !== "duplicate-attempt") throw e;
            },
          );
        });
      },
    );
    await t.test(
      "abort after final add preserves the journal and never publishes success",
      async () => {
        await page.evaluate(async () => {
          const { db, model, exec } = window;
          const ticket = await exec.approve(model, "abort-request", "rollback");
          const original = IDBObjectStore.prototype.delete;
          IDBObjectStore.prototype.delete = function (...args) {
            const req = original.apply(this, args);
            if (this.name === "pending") this.transaction.abort();
            return req;
          };
          let failed = false;
          try {
            await db.run(exec, ticket);
          } catch (e) {
            if (e.name !== "AbortError" && e.message !== "transaction-aborted")
              throw e;
            failed = true;
          } finally {
            IDBObjectStore.prototype.delete = original;
          }
          if (!failed || (await db.read("rollback")))
            throw Error("finalization was not atomic");
          if ((await db.origin("a")) !== "local")
            throw Error("unexpected origin");
        });
      },
    );
    await t.test(
      "F2-AC04 | journal a cancellation and deadline with real workers",
      async () => {
        await page.evaluate(async () => {
          const { db, model } = window;
          for (const mode of ["cancel", "timeout"]) {
            let now = 0;
            const clock = {
              now: () => now,
              after(ms, callback) {
                const handle = window.setTimeout(callback, ms);
                return () => window.clearTimeout(handle);
              },
            };
            const executor = window.createExecutor(
              () => {
                const worker = new Worker("/worker.js");
                worker.addEventListener("message", ({ data }) => {
                  if (data.type !== "frame") return;
                  if (data.frame.step === 10)
                    data.frame.diagnostics.push({
                      code: "probe",
                      key: "TA",
                      severity: "warning",
                      message: "injected warning",
                    });
                  // Three frames have already been acknowledged when the fourth arrives.
                  if (data.frame.step === 40) {
                    if (mode === "cancel") void executor.cancel(mode);
                    else now = 30000;
                  }
                });
                return worker;
              },
              async () => "test-approval",
              clock,
            );
            const ticket = await executor.approve(
              model,
              "request-" + mode,
              mode,
            );
            await db.run(executor, ticket);
          }
        });
      },
    );
    page = await open("source");
    await t.test(
      "F2-AC04/05/06 | incomplete traces and warning details survive restart",
      async () => {
        for (const id of ["cancel", "timeout"]) {
          const { row, trace } = await page.evaluate(async (id) => {
            const db = window.db;
            const row = await db.read(id);
            const trace = JSON.parse(
              new TextDecoder().decode(await db.artifacts(id).read("trace")),
            );
            return { row, trace };
          }, id);
          assert.deepEqual(
            row.events.map((e) => e.state),
            [
              "queued",
              "running",
              "running",
              "running",
              id === "cancel" ? "cancelled" : "failed",
            ],
          );
          assert.equal(
            row.events.at(-1).reason,
            id === "cancel" ? "cancelled" : "timeout",
          );
          assert.equal(row.record.usability, "unusable");
          assert.equal(row.result, undefined);
          assert.equal(trace.incomplete, true);
          assert.deepEqual(
            trace.frames.map((f) => f.step),
            [10, 20, 30],
          );
          const warning = trace.frames[0].diagnostics[0];
          assert.deepEqual(warning, {
            code: "probe",
            key: "TA",
            severity: "warning",
            message: "injected warning",
          });
          assert.deepEqual(row.events[1].diagnostics[0].nativeData, warning);
          assert.deepEqual(row.record.diagnostics.at(-1).nativeData, warning);
          await assert.rejects(
            page.evaluate(
              (id) =>
                window.exec.approveReplay(window.db, id, "other", "child"),
              id,
            ),
            /replay-source-unusable/,
          );
        }
      },
    );

    await t.test(
      "restart persists results and recovers only abandoned attempts",
      async () => {
        assert.equal(await page.evaluate(() => window.readText()), wire);
        const aborted = await page.evaluate(() => window.db.read("rollback"));
        assert.equal(aborted.events.at(-1).reason, "interrupted");
        assert.equal(aborted.events.at(-1).steps, 100);
        assert.equal(aborted.result, undefined);
        const row = await page.evaluate(() => window.db.read("orphan"));
        assert.equal(row.events.at(-1).reason, "interrupted");
        assert.equal(row.events.at(-1).steps, 10);
        assert.equal(row.record.usability, "unusable");
        assert.equal(row.result, undefined);
      },
    );
    await t.test(
      "retired component and fork rejection after restart",
      async () => {
        for (const [patch, reason] of [
          [{ componentIds: ["removed"] }, /retired-id/],
          [{ parentRevisionId: "previous" }, /revision-fork/],
        ]) {
          await assert.rejects(
            page.evaluate(
              (patch) =>
                window.db.saveRevision({
                  ...window.model,
                  revisionId: "new",
                  parentRevisionId: "r",
                  ...patch,
                }),
              patch,
            ),
            reason,
          );
        }
      },
    );
    const afterRestart = await page.evaluate(() => window.readText());
    page = await open("recipient");
    await page.evaluate((w) => {
      window.wire = w;
    }, afterRestart);
    await t.test(
      "untrusted imports refuse corruption, duplicate keys and unsupported versions",
      async () => {
        const rejected = await page.evaluate(async () => {
          const utf8 = new TextEncoder();
          const bad = [
            new Uint8Array([255]),
            new Uint8Array(16777217),
            utf8.encode("[".repeat(65) + "]".repeat(65)),
            utf8.encode('{"__proto__":{}}'),
            utf8.encode('{"a":1,"a":2}'),
            utf8.encode(window.wire.replace("approval", "tampered")),
          ];
          window.rewrite = async (mutate) => {
            const data = JSON.parse(window.wire);
            await mutate(data.payload);
            const hash = await crypto.subtle.digest(
              "SHA-256",
              utf8.encode(window.canonical(data.payload)),
            );
            data.sha256 = Array.from(new Uint8Array(hash), (x) =>
              x.toString(16).padStart(2, "0"),
            ).join("");
            return utf8.encode(window.canonical(data));
          };
          for (const change of [
            (p) => (p.bundle.events.at(-1).simulatedSeconds += 1),
            (p) => (p.bundle.intent.limits.chunkSteps = 5),
            (p) => (p.bundle.record.environment.reason = "timeout"),
            (p) => (p.bundle.result.metadata.timeUnit = "h"),
            (p) => (p.bundle.record.diagnostics = []),
            (p) => (p.bundle.result.metadata.dt = 0),
            (p) => (p.bundle.record.evidence[0].scope = "changed"),
            (p) => (p.bundle.descriptor.evidence[0].source = "unrelated"),
            (p) => (p.format = "platform-run/2"),
            (p) => (p.bundle.schemaVersion = 2),
            (p) => p.entries.push(p.entries[0]),
            (p) => (p.entries[0].base64 = "!!!!"),
            (p) => (p.bundle.artifacts[0].sha256 = "a".repeat(64)),
            (p) => (p.bundle.retiredIds = []),
            (p) => (p.bundle.result.results[0].values[0] += 1),
            (p) => (p.bundle.record.artifactRefs[0] = "bad"),
            (p) => (p.bundle.result.physicalValidation = "referenced"),
          ])
            bad.push(await window.rewrite(change));
          for (const bytes of bad) {
            try {
              await window.db.importBundle(bytes);
              throw Error("accepted corrupt data");
            } catch (e) {
              if (e.message === "accepted corrupt data") throw e;
            }
          }
          return window.db.list();
        });
        assert.deepEqual(rejected, []);
      },
    );
    await t.test(
      "quota exception and transaction abort leave no run or lineage",
      async () => {
        for (const mode of ["quota", "abort"]) {
          const result = await page.evaluate(async (mode) => {
            const store = await window.openRunStore(mode);
            const original = IDBObjectStore.prototype.add;
            IDBObjectStore.prototype.add = function (...args) {
              if (this.name === "runs") {
                if (mode === "quota")
                  throw new DOMException("full", "QuotaExceededError");
                const req = original.apply(this, args);
                this.transaction.abort();
                return req;
              }
              return original.apply(this, args);
            };
            let error;
            try {
              await store.importBundle(new TextEncoder().encode(window.wire));
            } catch (e) {
              error = e.name;
            } finally {
              IDBObjectStore.prototype.add = original;
            }
            const root = { ...window.model, revisionId: "unrelated" };
            delete root.parentRevisionId;
            await store.saveRevision(root);
            const ids = await store.list();
            store.close();
            return { ids, error };
          }, mode);
          assert.deepEqual(result.ids, []);
          assert.ok(result.error);
          if (mode === "quota")
            assert.equal(result.error, "QuotaExceededError");
        }
      },
    );
    await t.test(
      "fresh profile roundtrip, idempotent import and conflicting attempt",
      async () => {
        const result = await page.evaluate(async () => {
          const { db } = window;
          const bytes = new TextEncoder().encode(window.wire);
          const first = await db.importBundle(bytes),
            second = await db.importBundle(bytes);
          const changed = await window.rewrite(
            (p) => (p.bundle.approvalRef = "other"),
          );
          let conflict;
          try {
            await db.importBundle(changed);
          } catch (e) {
            conflict = e.message;
          }
          const bundle = await db.read("a");
          const native = await db.artifacts("a").read("native-record");
          return {
            first,
            second,
            conflict,
            signed: Object.is(bundle.revision.editorMetadata.offset, -0),
            native: new TextDecoder().decode(native),
            origin: await db.origin("a"),
            wire: await window.readText(),
          };
        });
        assert.equal(result.first, "created");
        assert.equal(result.second, "identical");
        assert.equal(result.conflict, "attempt-conflict");
        assert.ok(result.signed);
        assert.equal(result.origin, "imported");
        assert.equal(result.wire, wire);
        assert.equal(JSON.parse(result.native).checkpoints.length, 11);
      },
    );
    await t.test(
      "replay requires fresh approval, immutable source and original build",
      async () => {
        const result = await page.evaluate(async () => {
          const { db } = window;
          let count = 0;
          const deny = window.createExecutor(
            () => new Worker("/worker.js"),
            async (p) => {
              if (!Object.isFrozen(p.replay)) throw Error("mutable binding");
              count++;
              return null;
            },
          );
          async function reject(p) {
            try {
              await p;
            } catch (e) {
              return e.message;
            }
            throw Error("unexpected approval");
          }
          const refusal = await reject(
            deny.approveReplay(db, "a", "new", "denied"),
          );
          await reject(deny.approveReplay(db, "a", "q", "reuse"));
          await reject(deny.approveReplay(db, "a", "new", "a"));
          for (const patch of [
            { runtimeVersion: "0.1.0" },
            { policy: "exact-cover" },
            { policy: "unknown" },
            { adapterBuild: "stale" },
            { manifestDigest: "0".repeat(64) },
          ]) {
            const bytes = await window.rewrite((p) => {
              Object.assign(p.bundle.intent, patch);
              Object.assign(p.bundle.result.metadata, patch);
            });
            await reject(
              deny.approveReplay(
                { exportBundle: async () => bytes },
                "a",
                "new",
                "bad",
              ),
            );
          }
          return { refusal, count, ids: await db.list() };
        });
        assert.deepEqual(result, {
          refusal: "approval-denied",
          count: 1,
          ids: ["a"],
        });
      },
    );
    await t.test(
      "native replay after profile transfer and independent ten-frame comparison",
      async () => {
        const data = await page.evaluate(async () => {
          const { db } = window;
          const executor = window.createExecutor(
            () => new Worker("/worker.js"),
            async (preview) =>
              preview.replay?.sourceId === "a" ? "new-review" : null,
          );
          const ticket = await executor.approveReplay(
            db,
            "a",
            "q-replay",
            "linked",
          );
          const row = await db.run(executor, ticket);
          return {
            approval: row.approvalRef,
            parent: row.intent.parentAttemptId,
            origin: await db.origin("linked"),
            source: await window.readText(),
            proof: row.record.environment.replay,
            ids: await db.list(),
            status: row.record.status,
          };
        });
        assert.equal(data.status, "completed");
        assert.equal(data.approval, "new-review");
        assert.equal(data.origin, "local");
        assert.equal(data.parent, "a");
        assert.equal(data.source, wire);
        assert.deepEqual(data.ids, ["a", "linked"]);
        assert.equal(data.proof.comparison.matched, true);
        assert.equal(data.proof.comparison.matchedFrames, 10);
        assert.deepEqual(data.proof.comparison.native, {
          matched: true,
          compared: 11,
          difference: null,
        });
      },
    );
    for (const mode of ["observable", "diagnostic", "missing-proof"]) {
      await t.test("withhold results on " + mode, async () => {
        const result = await page.evaluate(async (mode) => {
          const store = await window.openRunStore(mode);
          const bytes = await window.rewrite(async (p) => {
            async function update(id, fn) {
              const entry = p.entries.find((e) => e.id === id);
              const value = JSON.parse(atob(entry.base64));
              fn(value);
              const text = JSON.stringify(value);
              entry.base64 = btoa(text);
              const descriptor = p.bundle.artifacts.find(
                (d) => d.artifactId === id,
              );
              descriptor.byteLength = text.length;
              const hash = await crypto.subtle.digest(
                "SHA-256",
                new TextEncoder().encode(text),
              );
              descriptor.sha256 = Array.from(new Uint8Array(hash), (x) =>
                x.toString(16).padStart(2, "0"),
              ).join("");
            }
            if (mode === "observable") {
              await update(
                "native-record",
                (r) => (r.checkpoints[5].obs.TA += 1),
              );
              await update("trace", (r) => (r.frames[4].obs.TA += 1));
              p.bundle.result.results.find(
                (row) => row.key === "TA",
              ).values[4] += 1;
            }
            if (mode === "diagnostic")
              await update("trace", (r) =>
                r.frames[3].diagnostics.push({
                  code: "extra",
                  severity: "warning",
                  message: "unexpected",
                }),
              );
          });
          await store.importBundle(bytes);
          const executor = window.createExecutor(
            () => {
              const worker = new Worker("/worker.js");
              if (mode === "missing-proof")
                worker.addEventListener("message", ({ data }) => {
                  if (data.type === "done") delete data.nativeCheck;
                });
              return worker;
            },
            async () => "compare",
          );
          const ticket = await executor.approveReplay(
            store,
            "a",
            "repro",
            "child",
          );
          const child = await store.run(executor, ticket);
          const original = await store.exportBundle("a");
          store.close();
          return {
            immutable: original.every((x, i) => x === bytes[i]),
            status: child.record.status,
            usable: !!child.result,
            check: child.record.environment.replay.comparison,
          };
        }, mode);
        assert.equal(result.immutable, true);
        assert.equal(result.status, "failed");
        assert.equal(result.usable, false);
        if (mode === "observable") {
          assert.equal(result.check.first.step, 50);
          assert.equal(result.check.first.field, "/obs/TA");
          assert.equal(
            result.check.first.expected,
            result.check.first.actual + 1,
          );
          assert.equal(result.check.native.compared, 6);
        } else if (mode === "diagnostic") {
          assert.equal(result.check.native.matched, true);
          assert.equal(result.check.matchedFrames, 9);
          assert.equal(result.check.first.step, 40);
          assert.equal(result.check.first.field, "/diagnostics/0");
        } else assert.equal(result.check, null);
      });
    }
    page = await open("recipient");
    await t.test(
      "F2-AC09 | preserve the T1 evidence through restart, transfer and replay",
      async () => {
        const original = JSON.parse(wire).payload.bundle;
        const expected = original.descriptor.evidence;
        assert.equal(expected.length, 1);
        assert.equal(expected[0].kind, "integration");
        assert.equal(expected[0].source, "tests/thermal.test.mjs");
        assert.equal(expected[0].scope, "T1 direct driver comparison");
        assert.equal(
          expected[0].limitations,
          "Same-host scalar integration only",
        );
        const [parent, child] = await page.evaluate(async () => [
          await window.db.read("a"),
          await window.db.read("linked"),
        ]);
        for (const bundle of [original, parent, child]) {
          for (const layer of [
            bundle.descriptor,
            bundle.record,
            bundle.result,
          ]) {
            assert.equal(layer.physicalValidation, "not-established");
            assert.deepEqual(layer.evidence, expected);
          }
          assert.deepEqual(
            bundle.events.map((e) => e.sequence),
            Array.from({ length: 12 }, (_, i) => i),
          );
          assert.deepEqual(
            bundle.events.map((e) => e.steps),
            [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 100],
          );
          assert.equal(
            bundle.events.at(-1).simulatedSeconds,
            bundle.result.metadata.achievedTime,
          );
          assert.equal(bundle.record.environment.incomplete, false);
        }
        assert.deepEqual(child.result.results, parent.result.results);
        assert.equal(
          child.record.environment.replay.nativeSha256,
          parent.artifacts.find((d) => d.role === "native-record").sha256,
        );
      },
    );
    await t.test(
      "linked comparison and original survive a second restart",
      async () => {
        const proof = await page.evaluate(
          async () =>
            (await window.db.read("linked")).record.environment.replay,
        );
        assert.equal(proof.comparison.native.compared, 11);
        assert.equal(await page.evaluate(() => window.readText()), wire);
      },
    );
    await t.test(
      "F2-AC07 | restore from backup after clearing storage and refuse a newer database",
      async () => {
        const result = await page.evaluate(async () => {
          const name = "loss-test";
          const bytes = await window.db.exportBundle("a");
          const original = await window.openRunStore(name);
          await original.importBundle(bytes);
          original.close();
          const request = (req) =>
            new Promise((resolve, reject) => {
              req.onsuccess = () => resolve(req.result);
              req.onerror = () => reject(req.error);
            });
          await request(window.indexedDB.deleteDatabase(name));
          const empty = await window.openRunStore(name);
          const ids = await empty.list();
          await empty.importBundle(bytes);
          const restored = await empty.exportBundle("a");
          empty.close();
          const newer = await request(window.indexedDB.open(name, 2));
          newer.close();
          let refusal;
          try {
            await window.openRunStore(name);
          } catch (e) {
            refusal = e.name;
          }
          return {
            ids,
            exact:
              restored.length === bytes.length &&
              restored.every((x, i) => x === bytes[i]),
            refusal,
          };
        });
        assert.deepEqual(result, {
          ids: [],
          exact: true,
          refusal: "VersionError",
        });
      },
    );
  } finally {
    await context?.close();
    await rm(dir, { force: true, recursive: true });
  }
});
