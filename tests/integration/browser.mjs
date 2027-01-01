/* global window, Worker, performance, TextDecoder */
import { chromium } from "playwright";
import { build } from "esbuild";
import test from "node:test";
import assert from "node:assert/strict";
import { revision } from "./model.mjs";

async function bundle(contents) {
  const output = await build({
    stdin: { contents, resolveDir: process.cwd() },
    platform: "browser",
    bundle: true,
    write: false,
    metafile: true,
  });
  if (contents.includes("@platform/browser'"))
    assert.ok(
      !Object.keys(output.metafile.inputs).some(
        (p) => p.includes("@simengr/") || p.includes("packages/native/"),
      ),
    );
  return output.outputFiles[0].text;
}
test("Chromium dedicated worker under self-only CSP", async (t) => {
  const scripts = {
    "host.js": await bundle(
      "import {createExecutor} from '@platform/browser';import {parseRecord} from '@platform/core';Object.assign(window,{createExecutor,parseRecord})",
    ),
    "worker.js": await bundle("import '@platform/browser/worker'"),
    "direct.js": await bundle(
      "import {direct} from './tests/integration/direct.mjs';onmessage=e=>postMessage(direct(e.data))",
    ),
    "crash.js": "onmessage=()=>{throw Error('deliberate crash')}",
    "blocked.js": "onmessage=()=>{postMessage({ready:true});for(;;){}}",
  };
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  try {
    const page = await browser.newPage();
    const origin = "https://integration.invalid/";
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
    for (const mode of ["complete", "cancel", "crash", "blocked", "corrupt"]) {
      await t.test(mode, async () => {
        const data = await page.evaluate(
          async ({ model, mode }) => {
            let executing = false;
            let hardStop = false;
            let acknowledged = false;
            let started;
            const executor = window.createExecutor(
              () => {
                const fault = executing && ["blocked", "crash"].includes(mode);
                const worker = new Worker(
                  fault ? "/" + mode + ".js" : "/worker.js",
                );
                if (executing)
                  worker.addEventListener("message", ({ data }) => {
                    if (mode === "corrupt" && data.type === "done")
                      data.result.results[0].values[0] += 1;
                    if (data.ready) {
                      started = performance.now();
                      void executor.cancel("a");
                    }
                    if (data.type === "cancelled") acknowledged = true;
                  });
                return worker;
              },
              async (preview) =>
                preview.diagnostics.some((d) => d.code === "envelope-unchecked")
                  ? "host-review"
                  : null,
            );
            const ticket = await executor.approve(model, "q", "a");
            executing = true;
            const events = [];
            const output = await executor.start(ticket, async (e) => {
              events.push(e);
              if (e.state === "completed") await executor.cancel("a");
              if (mode === "cancel" && e.steps === 30 && e.state === "running")
                await executor.cancel("a");
            });
            if (started !== undefined)
              hardStop = performance.now() - started >= 990;
            const { record, artifacts, result } = output;
            window.parseRecord("RunBundle", {
              kind: "RunBundle",
              schemaVersion: 1,
              intent: ticket.intent,
              revision: model,
              descriptor: ticket.preview.descriptor,
              record,
              approvalRef: ticket.approvalRef,
              events,
              artifacts,
              retiredIds: [],
              ...(result ? { result } : {}),
            });
            async function read(id) {
              return new TextDecoder().decode(await output.bytes.read(id));
            }
            const trace = JSON.parse(await read("trace"));
            let equal = false;
            if (result) {
              const baseline = await new Promise((resolve, reject) => {
                const driver = new Worker("/direct.js");
                driver.onmessage = (e) => {
                  driver.terminate();
                  resolve(e.data);
                };
                driver.onerror = () => reject(Error("direct driver failed"));
                driver.postMessage(model.payload);
              });
              const normalize = (frames) =>
                frames.map((frame) => {
                  delete frame.stepMs;
                  return frame;
                });
              equal =
                (await read("native-record")) === baseline.nativeRecord &&
                JSON.stringify(normalize(trace.frames)) ===
                  JSON.stringify(normalize(baseline.frames)) &&
                result.results.every((row) =>
                  row.values.every((v, i) =>
                    Object.is(v, baseline.frames[i].obs[row.key]),
                  ),
                );
            }
            return {
              hardStop,
              acknowledged,
              equal,
              usable: !!result,
              incomplete: trace.incomplete,
              steps: trace.frames.length * 10,
              events,
            };
          },
          { mode, model: revision },
        );
        const last = data.events.at(-1);
        assert.equal(
          data.events.filter((e) => !["queued", "running"].includes(e.state))
            .length,
          1,
        );
        assert.equal(data.usable, mode === "complete");
        assert.equal(data.incomplete, !data.usable);
        if (mode === "complete") {
          assert.equal(last.state, "completed");
          assert.equal(data.equal, true);
          assert.equal(data.events.length, 12);
        } else if (mode === "corrupt")
          assert.equal(last.reason, "invalid-output");
        else if (mode === "crash") assert.equal(last.reason, "worker-error");
        else {
          assert.equal(last.state, "cancelled");
          if (mode === "blocked") assert.ok(data.hardStop);
          else {
            assert.equal(data.steps, 30);
            assert.ok(data.acknowledged);
          }
        }
      });
    }
  } finally {
    await browser.close();
  }
});
