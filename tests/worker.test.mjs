import { TextDecoder } from "node:util";
import test from "node:test";
import assert from "node:assert/strict";
import { createExecutor } from "@platform/browser";
import { prepareThermalPair, thermalBuild } from "@platform/native";
import { revision } from "./integration/model.mjs";
import { direct } from "./integration/direct.mjs";
const trace = direct(revision.payload);
const flush = async () => {
  for (let n = 0; n < 10; n++) await Promise.resolve();
};
function fixture(confirm = async () => "host") {
  let now = 0;
  const timers = new Map();
  const clock = {
    now: () => now,
    after(ms, fn) {
      timers.set(fn, ms + now);
      return () => timers.delete(fn);
    },
  };
  function advance(ms) {
    now += ms;
    for (const [fn, at] of timers)
      if (now >= at) {
        timers.delete(fn);
        fn();
      }
  }
  const events = [],
    workers = [],
    commands = [];
  const executor = createExecutor(
    () => {
      const w = {
        stopped: false,
        terminate() {
          w.stopped = true;
        },
        postMessage(c) {
          const { attemptId, requestId, sequence, parentAttemptId } = c;
          if (c.type === "prepare") {
            const prep = prepareThermalPair(c.revision, requestId);
            w.onmessage({
              data: {
                attemptId,
                sequence,
                type: "prepared",
                preview: {
                  ...prep,
                  intent: {
                    kind: "ExecutionIntent",
                    schemaVersion: 1,
                    attemptId,
                    ...(parentAttemptId ? { parentAttemptId } : {}),
                    request: prep.request,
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
                  },
                },
              },
            });
          } else commands.push(structuredClone(c));
        },
      };
      workers.push(w);
      return w;
    },
    confirm,
    clock,
  );
  const emit = async (e) => {
    events.push(e);
  };
  const approve = (id = "a", parent) =>
    executor.approve(revision, "q", id, parent);
  function send(overrides = {}) {
    workers.at(-1).onmessage({
      data: {
        attemptId: "a",
        sequence: 1,
        type: "frame",
        frame: structuredClone(trace.frames[0]),
        ...overrides,
      },
    });
  }
  return { executor, approve, emit, events, workers, advance, send, commands };
}
test("only the issued single-use approval can dispatch a frozen attempt", async () => {
  const { approve, executor, emit, events, workers } = fixture();
  const ticket = await approve();
  assert.ok(Object.isFrozen(ticket.preview.revision.payload));
  assert.ok(Object.isFrozen(ticket.intent.limits));
  for (const invalid of [
    { ...ticket },
    { ...ticket, intent: { ...ticket.intent, attemptId: "b" } },
    JSON.parse(JSON.stringify(ticket)),
  ])
    await assert.rejects(executor.start(invalid, emit), /approval-required/);
  const pending = executor.start(ticket, emit);
  await executor.cancel("a");
  assert.equal((await pending).record.status, "cancelled");
  assert.deepEqual(
    events.map((e) => e.state),
    ["queued", "cancelled"],
  );
  assert.equal(workers.length, 1);
  await assert.rejects(executor.start(ticket, emit), /approval-required/);
  await assert.rejects(approve(), /duplicate-attempt/);
  await assert.rejects(fixture(async () => null).approve(), /approval-denied/);
});
test("busy refusal, deadline, late traffic and explicit linked retry", async () => {
  const { approve, executor, emit, events, advance, workers, send } = fixture();
  const a = await approve(),
    b = await approve("b", "a");
  const pending = executor.start(a, emit);
  await assert.rejects(executor.start(b, emit), /busy/);
  await flush();
  advance(29999);
  assert.equal(workers.at(-1).stopped, false);
  advance(1);
  send();
  await executor.cancel("a");
  const out = await pending;
  assert.equal(events.at(-1).reason, "timeout");
  assert.equal(events.length, 2);
  assert.equal(out.result, undefined);
  assert.equal(out.record.usability, "unusable");
  assert.equal(out.record.environment.incomplete, true);
  assert.equal(b.intent.parentAttemptId, "a");
  const retry = executor.start(b, emit);
  await flush();
  workers.at(-1).onerror();
  assert.equal((await retry).record.environment.reason, "worker-error");
});
test("stale and duplicate frames ignored, cancellation wins before late completion", async () => {
  const { approve, executor, emit, events, advance, workers, send, commands } =
    fixture();
  const pending = executor.start(await approve(), emit);
  await flush();
  send({ attemptId: "stale" });
  send({ sequence: 4 });
  send();
  send();
  await flush();
  send();
  await executor.cancel("wrong");
  await executor.cancel("a");
  send({ type: "done", sequence: 2 });
  workers.at(-1).onerror();
  advance(999);
  assert.equal(workers.at(-1).stopped, false);
  advance(1);
  const out = await pending;
  assert.equal(workers.at(-1).stopped, true);
  assert.deepEqual(
    commands.map((c) => c.type),
    ["start", "next", "cancel"],
  );
  assert.deepEqual(
    events.map((e) => e.steps),
    [0, 10, 10],
  );
  assert.equal(out.record.status, "cancelled");
  const bytes = await out.bytes.read("trace");
  const traceData = JSON.parse(new TextDecoder().decode(bytes));
  assert.equal(traceData.frames.length, 1);
  assert.equal(traceData.incomplete, true);
  bytes[0] = 0;
  assert.notEqual((await out.bytes.read("trace"))[0], 0);
});
test("retain native error details and suppress results", async () => {
  const { approve, executor, emit, send, events } = fixture();
  const pending = executor.start(await approve(), emit);
  await flush();
  const fault = {
    code: "fault",
    severity: "error",
    key: "TA",
    message: "test",
  };
  send({ frame: { ...trace.frames[0], diagnostics: [fault] } });
  const out = await pending;
  assert.equal(events.at(-1).reason, "invalid-output");
  assert.deepEqual(out.record.diagnostics.at(-1).nativeData, fault);
  assert.equal(out.result, undefined);
});
test("malformed progress or premature completion cannot publish a result", async () => {
  for (const bad of [
    { type: "done" },
    { frame: { ...trace.frames[0], step: 20 } },
    { frame: { ...trace.frames[0], obs: { t: NaN } } },
  ]) {
    const { approve, executor, emit, send } = fixture();
    const pending = executor.start(await approve(), emit);
    await flush();
    send(bad);
    assert.equal((await pending).record.environment.reason, "invalid-output");
  }
});
test("event write errors surface and prevent further dispatch", async () => {
  for (const state of ["queued", "running", "failed"]) {
    const { approve, executor, send, workers, commands } = fixture();
    const pending = executor.start(await approve(), async (e) => {
      if (e.state === state) throw Error("storage");
    });
    await flush();
    if (state === "running") send();
    if (state === "failed") workers.at(-1).onerror();
    await assert.rejects(pending, /storage/);
    assert.ok(workers.every((w) => w.stopped));
    assert.equal(commands.length, state === "queued" ? 0 : 1);
  }
});
