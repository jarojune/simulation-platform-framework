import type {
  Diagnostic,
  EngineDescriptor,
  ExecutionIntent,
  ModelRevision,
  ResultEnvelope,
} from "@platform/contracts";

export type Preview = {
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
    | { type: "start"; intent: ExecutionIntent; approvalRef: string }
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
    | { type: "done"; nativeRecord: string; result: ResultEnvelope }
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
