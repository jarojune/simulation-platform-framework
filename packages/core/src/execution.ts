import type {
  ExecutionIntent,
  JobEvent,
  RunBundle,
  ArtifactDescriptor,
  RunRecord,
  ResultEnvelope,
} from "@platform/contracts";

// A host must verify approval against this exact intent before dispatch.
// Imported approval references are historical data, never credentials.
export interface ApprovedExecution {
  readonly intent: ExecutionIntent;
  readonly approvalRef: string;
  // Host-owned capability must be checked at dispatch and cannot come from JSON.
  readonly grant: symbol;
}
export interface ApprovalPort {
  authorize(intent: ExecutionIntent): Promise<ApprovedExecution | null>;
}
export interface ExecutionPort {
  start(
    approved: ApprovedExecution,
    emit: (event: JobEvent) => Promise<void>,
  ): Promise<{
    readonly record: RunRecord;
    readonly result?: ResultEnvelope;
    readonly artifacts: readonly ArtifactDescriptor[];
    readonly bytes: ArtifactSource;
  }>;
  cancel(attemptId: string): Promise<void>;
}
export interface ArtifactSource {
  read(artifactId: string): Promise<Uint8Array>;
}
export interface RunStore {
  create(
    intent: ExecutionIntent,
    approvalRef: string,
    context: {
      intent: ExecutionIntent;
      revision: RunBundle["revision"];
      descriptor: RunBundle["descriptor"];
      diagnostics: JobEvent["diagnostics"];
    },
  ): Promise<void>;
  append(event: JobEvent): Promise<void>;
  finalize(bundle: RunBundle, bytes: ArtifactSource): Promise<void>;
  read(attemptId: string): Promise<RunBundle | undefined>;
  list(): Promise<readonly string[]>;
  artifacts(attemptId: string): ArtifactSource;
  exportBundle(attemptId: string): Promise<Uint8Array>;
  importBundle(bytes: Uint8Array): Promise<"created" | "identical">;
}
