import type { Difference } from "@platform/core";
import type {
  Diagnostic,
  EngineDescriptor,
  ExecutionIntent,
  ModelRevision,
  ResultEnvelope,
} from "@platform/contracts";

export type NativeCheck = {
  matched: boolean;
  compared: number;
  difference: null | {
    step: number;
    key: string | null;
    expected: string | number | null;
    actual: string | number | null;
  };
};
export type ReplayBinding = {
  readonly sourceId: string;
  readonly archiveSha256: string;
  readonly nativeSha256: string;
  readonly traceSha256: string;
  readonly sameUserAgent: boolean;
};
export type Preview = {
  readonly replay?: ReplayBinding;
  readonly revision: ModelRevision;
  readonly intent: ExecutionIntent;
  readonly diagnostics: readonly Diagnostic[];
  readonly descriptor: EngineDescriptor;
};
export type Prepare = {
  type: "prepare";
  revision: ModelRevision;
  requestId: string;
  attemptId: string;
  parentAttemptId?: string;
};
type Header = { attemptId: string; sequence: number };
export type Command = Header &
  (
    | Prepare
    | {
        type: "start";
        replaySource?: string;
        intent: ExecutionIntent;
        approvalRef: string;
      }
    | { type: "next" | "cancel" }
  );
export type Frame = {
  step: number;
  seq: number;
  obs: Record<string, number>;
  diagnostics: readonly {
    severity: string;
    code: string;
    message: string;
    key?: string;
  }[];
};
export type Reply = Header &
  (
    | { type: "prepared"; preview: Preview }
    | { type: "frame"; frame: Frame }
    | {
        type: "done";
        nativeCheck?: NativeCheck;
        nativeRecord: string;
        result: ResultEnvelope;
      }
    | { type: "failed" | "cancelled" }
  );

export const pairLimits = Object.freeze({
  steps: 100,
  chunkSteps: 10,
  checkpointEvery: 10,
  timeoutMs: 30000,
  cancelGraceMs: 1000,
  maxBundleBytes: 16777216,
});

export type ReplayComparison = {
  matched: boolean;
  native: NativeCheck;
  matchedFrames: number;
  comparedFrames: number;
  first: (Difference & { index: number; step: number }) | null;
};
