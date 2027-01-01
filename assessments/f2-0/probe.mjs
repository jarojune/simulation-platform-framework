import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";
import { probe } from "./case.mjs";
const direct = probe();
assert.deepEqual(probe(), direct);
console.log(
  "Node repeat and native replay",
  direct.compared,
  direct.frames.at(-1).obs.t,
  "cover",
  direct.cover,
);
const bundle = await build({
  stdin: {
    contents: 'import {probe} from "./case.mjs"; self.postMessage(probe());',
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "browser",
  write: false,
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: true,
});
try {
  const page = await browser.newPage();
  const origin = "https://f2-probe.invalid/";
  await page.route(origin + "**", (route) => {
    const path = route.request().url().slice(origin.length);
    if (path === "worker.js")
      return route.fulfill({
        contentType: "text/javascript",
        body: bundle.outputFiles[0].text,
        headers: {
          "Content-Security-Policy": "default-src 'none'; script-src 'self'",
        },
      });
    if (path === "")
      return route.fulfill({
        contentType: "text/html",
        body: "<title>F2 probe</title>",
        headers: {
          "Content-Security-Policy":
            "default-src 'none'; script-src 'self'; worker-src 'self'",
        },
      });
    return route.abort();
  });
  await page.goto(origin);
  const output = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const worker = new Worker("/worker.js");
        const timeout = setTimeout(() => {
          worker.terminate();
          reject(Error("worker timeout"));
        }, 30000);
        worker.onmessage = (e) => {
          clearTimeout(timeout);
          worker.terminate();
          resolve(e.data);
        };
        worker.onerror = (e) => {
          clearTimeout(timeout);
          worker.terminate();
          reject(Error(e.message));
        };
      }),
  );
  assert.deepEqual(output, direct);
  const storage = async ({ raw, write }) => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open("compatibility", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("probe");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const tx = db.transaction("probe", write ? "readwrite" : "readonly");
    const store = tx.objectStore("probe");
    const request = write
      ? store.put({ raw, padding: new Uint8Array(16 * 1024 * 1024) }, "t1")
      : store.get("t1");
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    db.close();
    if (!write)
      return {
        raw: request.result.raw,
        bytes: request.result.padding.byteLength,
      };
  };
  await page.evaluate(storage, { raw: output.raw, write: true });
  await page.reload();
  assert.deepEqual(await page.evaluate(storage, { write: false }), {
    raw: direct.raw,
    bytes: 16 * 1024 * 1024,
  });
  console.log(
    "Chromium",
    browser.version(),
    "worker, replay, IndexedDB reload passed",
    bundle.outputFiles[0].contents.byteLength,
    "bundle bytes",
  );
} finally {
  await browser.close();
}
