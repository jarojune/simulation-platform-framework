/* global window, Worker, TextDecoder, TextEncoder, IDBObjectStore, crypto, DOMException */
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
    page = await open("source");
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
    page = await open("recipient");
    await page.evaluate((w) => {
      window.wire = w;
    }, wire);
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
            mutate(data.payload);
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
  } finally {
    await context?.close();
    await rm(dir, { force: true, recursive: true });
  }
});
