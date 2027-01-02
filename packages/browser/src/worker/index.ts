import { pairLimits } from "../protocol.js";
import {
  prepareThermalPair,
  runThermalPair,
  replayThermalPair,
  thermalBuild,
} from "@platform/native";
import { parseRecord } from "@platform/core";
import type { Command, Reply } from "../protocol.js";

let attempt: string | undefined;
let sequence = 0;
let resume: (() => void) | undefined;
let stopped = false;
const send = (reply: Reply) => self.postMessage(reply);

self.onmessage = async ({ data }: MessageEvent<Command>) => {
  const { attemptId, type } = data;
  if (stopped || (attempt !== undefined && attempt !== attemptId)) return;
  if (type === "cancel") {
    stopped = true;
    send({ type: "cancelled", attemptId, sequence });
    return;
  }
  if (data.sequence !== sequence) return;
  if (type === "next") {
    const next = resume;
    resume = undefined;
    next?.();
    return;
  }
  if (attempt !== undefined) return;
  attempt = attemptId;
  try {
    if (type === "prepare") {
      const prep = prepareThermalPair(data.revision, data.requestId);
      if (!prep.ok) throw Error("invalid model");
      const intent = parseRecord("ExecutionIntent", {
        kind: "ExecutionIntent",
        schemaVersion: 1,
        attemptId,
        ...(data.parentAttemptId !== undefined
          ? { parentAttemptId: data.parentAttemptId }
          : {}),
        request: prep.request,
        ...thermalBuild,
        policy: "fixed-ticks",
        limits: pairLimits,
      });
      const { revision, descriptor, diagnostics } = prep;
      send({
        type: "prepared",
        attemptId,
        sequence,
        preview: { intent, revision, descriptor, diagnostics },
      });
      return;
    }
    if (data.type !== "start" || data.intent.attemptId !== attemptId)
      throw Error("bad start");
    // The host has consumed its one-use grant. No symbol crosses the worker boundary.
    const run = await runThermalPair(
      data.intent,
      {
        authorize: async (intent) =>
          stopped
            ? null
            : { intent, grant: Symbol(), approvalRef: data.approvalRef },
      },
      (frame) =>
        new Promise<void>((resolve) => {
          if (stopped) return;
          resume = resolve;
          send({ type: "frame", attemptId, sequence: ++sequence, frame });
        }),
    );
    if (stopped) return;
    if (run.status !== "completed") throw Error("unusable");
    send({
      type: "done",
      ...(data.replaySource !== undefined
        ? {
            nativeCheck: replayThermalPair(data.replaySource, run.nativeRecord),
          }
        : {}),
      attemptId,
      sequence: ++sequence,
      nativeRecord: run.nativeRecord,
      result: run.result,
    });
  } catch {
    if (!stopped) send({ type: "failed", attemptId, sequence: ++sequence });
  }
};
