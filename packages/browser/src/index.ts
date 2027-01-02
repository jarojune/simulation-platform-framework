import {
  loadReplay,
  bindReplay,
  compareReplay,
  type ReplaySource,
} from "./replay.js";
import { pairLimits, type ReplayComparison } from "./protocol.js";
import type { Diagnostic, JobEvent } from "@platform/contracts";
import {
  parseRecord,
  type ApprovedExecution,
  type ExecutionPort,
  type RunStore,
} from "@platform/core";
import type { Command, Frame, Preview, Reply } from "./protocol.js";
import { report, validateOutput } from "./output.js";
export type { Preview } from "./protocol.js";

type Clock = { now(): number; after(ms: number, fn: () => void): () => void };
const wall: Clock = {
  now: () => performance.now(),
  after(ms, fn) {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
};
type Reason = NonNullable<JobEvent["reason"]>;
type Output = ReturnType<typeof validateOutput>;
type Decision = (preview: Preview) => Promise<string | null>;
type Ticket = ApprovedExecution & { readonly preview: Preview };

export function createExecutor(
  spawn: () => Worker,
  confirm: Decision,
  clock: Clock = wall,
) {
  const issued = new WeakMap<
    ApprovedExecution,
    { preview: Preview; source: ReplaySource | undefined }
  >();
  const used = new Set<string>();
  let active: { id: string; cancel: () => void } | undefined;

  async function prepare(
    model: unknown,
    requestId: string,
    attemptId: string,
    parentAttemptId?: string,
    source?: ReplaySource,
  ): Promise<Ticket> {
    const revision = parseRecord("ModelRevision", model);
    if (used.has(attemptId)) throw Error("duplicate-attempt");
    const worker = spawn();
    const prepared = await new Promise<Preview>((resolve, reject) => {
      const stop = clock.after(pairLimits.timeoutMs, () =>
        reject(Error("preparation-timeout")),
      );
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        try {
          if (
            data.type !== "prepared" ||
            data.attemptId !== attemptId ||
            data.sequence !== 0
          )
            throw Error("preparation-failed");
          const intent = parseRecord("ExecutionIntent", data.preview.intent);
          const descriptor = parseRecord(
            "EngineDescriptor",
            data.preview.descriptor,
          );
          const diagnostics = Object.freeze(
            data.preview.diagnostics.map((d) => parseRecord("Diagnostic", d)),
          );
          if (
            intent.attemptId !== attemptId ||
            intent.request.revisionId !== revision.revisionId ||
            intent.request.requestId !== requestId ||
            intent.parentAttemptId !== parentAttemptId ||
            descriptor.fixture ||
            descriptor.engineId !== intent.request.engineId ||
            descriptor.engineVersion !== intent.request.engineVersion ||
            descriptor.contractVersion !== intent.request.contractVersion ||
            !descriptor.capabilities.includes("tick") ||
            Object.entries(pairLimits).some(
              ([key, value]) => Reflect.get(intent.limits, key) !== value,
            ) ||
            Object.keys(revision.payload).length !==
              Object.keys(intent.request.parameters).length ||
            Object.entries(revision.payload).some(
              ([k, v]) => !Object.is(v, intent.request.parameters[k]),
            ) ||
            diagnostics.some((d) => d.blocking || d.severity === "error")
          )
            throw Error("invalid-preview");
          resolve(Object.freeze({ revision, intent, descriptor, diagnostics }));
        } catch (e) {
          reject(e);
        } finally {
          stop();
        }
      };
      worker.onerror = worker.onmessageerror = () => {
        stop();
        reject(Error("preparation-error"));
      };
      try {
        worker.postMessage({
          type: "prepare",
          sequence: 0,
          attemptId,
          requestId,
          revision,
          ...(parentAttemptId !== undefined ? { parentAttemptId } : {}),
        } satisfies Command);
      } catch (e) {
        stop();
        reject(e);
      }
    }).finally(() => worker.terminate());
    const preview = source ? bindReplay(source, prepared) : prepared;
    const approvalRef = await confirm(preview);
    if (!approvalRef?.trim()) throw Error("approval-denied");
    const ticket = Object.freeze({
      preview,
      intent: preview.intent,
      approvalRef,
      grant: Symbol(),
    });
    issued.set(ticket, { preview, source });
    return ticket;
  }

  const start: ExecutionPort["start"] = async (ticket, emit) => {
    const granted = issued.get(ticket);
    if (!granted) throw Error("approval-required");
    const { preview, source } = granted;
    let comparison: ReplayComparison | undefined;
    let mismatchedRecord: string | undefined;
    if (active) throw Error("busy");
    issued.delete(ticket);
    const { intent } = preview;
    const { attemptId, limits } = intent;
    if (used.has(attemptId)) throw Error("duplicate-attempt");
    used.add(attemptId);
    const frames: Frame[] = [];
    let traceBytes = 64;
    const diagnostics = [...preview.diagnostics];
    let worker: Worker | undefined;
    let startTime = clock.now();
    let sequence = 0,
      seconds = 0,
      waiting = false;
    let clearDeadline = () => {},
      clearGrace = () => {};
    let terminal: JobEvent | undefined;
    let writes = Promise.resolve();
    const end = deferred<Output | undefined>();
    function append(
      state: JobEvent["state"],
      items: readonly Diagnostic[],
      reason?: Reason,
    ) {
      const event = parseRecord("JobEvent", {
        kind: "JobEvent",
        schemaVersion: 1,
        attemptId,
        sequence: sequence++,
        state,
        steps: frames.length * limits.chunkSteps,
        simulatedSeconds: seconds,
        elapsedMs:
          state === "queued" ? 0 : Math.max(0, clock.now() - startTime),
        diagnostics: items,
        ...(reason ? { reason } : {}),
      });
      writes = writes.then(() => emit(event));
      // Terminal writes may reject during cooperative shutdown. Propagate at await.
      void writes.catch(() => {});
      return event;
    }
    function release(output?: Output) {
      clearGrace();
      worker?.terminate();
      worker = undefined;
      end.resolve(output);
    }
    function finish(reason?: Reason, output?: Output) {
      if (terminal) return;
      clearDeadline();
      terminal = append(
        reason === "cancelled" ? "cancelled" : reason ? "failed" : "completed",
        [],
        reason,
      );
      if (reason === "cancelled" && worker) {
        clearGrace = clock.after(limits.cancelGraceMs, () => release());
        try {
          worker.postMessage({
            type: "cancel",
            attemptId,
            sequence: frames.length,
          } satisfies Command);
          return;
        } catch {
          /* hard stop */
        }
      }
      release(output);
    }
    function expired() {
      return clock.now() - startTime >= limits.timeoutMs;
    }
    function fail() {
      finish(expired() ? "timeout" : "worker-error");
    }
    function receive({ data }: MessageEvent<Reply>) {
      if (terminal) {
        if (
          terminal.state === "cancelled" &&
          data?.attemptId === attemptId &&
          data.type === "cancelled"
        )
          release();
        return;
      }
      if (expired()) return finish("timeout");
      if (
        data?.attemptId !== attemptId ||
        data.sequence !== frames.length + 1 ||
        waiting
      )
        return;
      if (data.type === "failed") return fail();
      try {
        if (data.type === "done") {
          const output = validateOutput(preview, frames, data);
          const size = new TextEncoder().encode(
            output.raw + JSON.stringify({ incomplete: false, frames }),
          ).length;
          if (size > limits.maxBundleBytes) throw Error("budget");
          if (source) {
            comparison = compareReplay(
              source,
              frames,
              output.result,
              data.nativeCheck,
              diagnostics,
            );
            if (expired()) return finish("timeout");
            if (!comparison.matched) {
              mismatchedRecord = output.raw;
              return finish("invalid-output");
            }
          }
          return expired() ? finish("timeout") : finish(undefined, output);
        }
        if (data.type !== "frame") throw Error("unexpected message");
        const f = data.frame;
        const time = f.obs.t;
        if (
          f.step !== (frames.length + 1) * limits.chunkSteps ||
          f.step > limits.steps ||
          f.seq !== frames.length ||
          time === undefined ||
          !(time > seconds) ||
          Object.keys(f.obs).length !== 19 ||
          !Object.values(f.obs).every(Number.isFinite)
        )
          throw Error("invalid frame");
        traceBytes += new TextEncoder().encode(JSON.stringify(f)).length + 1;
        if (traceBytes > limits.maxBundleBytes) throw Error("trace budget");
        const items = f.diagnostics.map((d) =>
          parseRecord("Diagnostic", {
            kind: "Diagnostic",
            schemaVersion: 1,
            code: d.code,
            nativeCode: d.code,
            severity: d.severity,
            blocking: d.severity === "error",
            source: "thermal-network",
            pointer: "",
            message: d.message,
            nativeData: d,
          }),
        );
        frames.push(f);
        seconds = time;
        diagnostics.push(...items);
        append("running", items);
        waiting = true;
        void writes.then(
          () => {
            if (terminal) return;
            if (expired()) return finish("timeout");
            if (items.some((d) => d.blocking)) return finish("invalid-output");
            waiting = false;
            try {
              worker?.postMessage({
                type: "next",
                attemptId,
                sequence: frames.length,
              } satisfies Command);
            } catch {
              fail();
            }
          },
          () => finish("storage-error"),
        );
      } catch {
        finish("invalid-output");
      }
    }
    active = {
      id: attemptId,
      cancel: () => finish(worker && expired() ? "timeout" : "cancelled"),
    };
    try {
      append("queued", preview.diagnostics);
      await writes;
      if (!terminal) {
        startTime = clock.now();
        clearDeadline = clock.after(limits.timeoutMs, () => finish("timeout"));
        try {
          worker = spawn();
          worker.onerror = worker.onmessageerror = fail;
          worker.onmessage = receive;
          worker.postMessage({
            type: "start",
            attemptId,
            sequence: 0,
            intent,
            approvalRef: ticket.approvalRef,
            ...(source ? { replaySource: source.raw } : {}),
          } satisfies Command);
        } catch {
          fail();
        }
      }
      const output = await end.promise;
      await writes;
      return await report(
        preview,
        terminal!,
        frames,
        diagnostics,
        output,
        comparison,
        mismatchedRecord,
      );
    } finally {
      clearDeadline();
      clearGrace();
      worker?.terminate();
      active = undefined;
    }
  };
  return {
    approve(
      model: unknown,
      requestId: string,
      attemptId: string,
      parentAttemptId?: string,
    ) {
      return prepare(model, requestId, attemptId, parentAttemptId);
    },
    async approveReplay(
      store: Pick<RunStore, "exportBundle">,
      sourceId: string,
      requestId: string,
      attemptId: string,
    ) {
      const source = await loadReplay(store, sourceId);
      return prepare(
        source.bundle.revision,
        requestId,
        attemptId,
        sourceId,
        source,
      );
    },
    start,
    async cancel(id: string) {
      if (active?.id === id) active.cancel();
    },
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
export { openRunStore } from "./store.js";
