// Small schema constructors retain literal types so the wire types follow the schemas.
export type Json =
  | null
  | boolean
  | number
  | string
  | readonly Json[]
  | { readonly [key: string]: Json };
type Fields = Record<string, object>;
function object<
  const R extends Fields,
  const O extends Fields = Record<never, never>,
>(required: R, optional?: O) {
  return {
    type: "object",
    properties: { ...required, ...optional } as R & O,
    required: Object.keys(required) as (keyof R)[],
    additionalProperties: false,
  } as const;
}
function list<const T extends object>(items: T) {
  return { type: "array", items } as const;
}
function choice<const T extends readonly string[]>(...values: T) {
  return { type: "string", enum: values } as const;
}
type Wire<S> = S extends { const: infer C }
  ? C
  : S extends { enum: readonly (infer E)[] }
    ? E
    : S extends { oneOf: readonly (infer U)[] }
      ? Wire<U>
      : S extends { type: "array"; items: infer I }
        ? readonly Wire<I>[]
        : S extends { properties: infer P; required: readonly (infer K)[] }
          ? {
              readonly [A in keyof P as A extends K ? A : never]: Wire<P[A]>;
            } & {
              readonly [A in keyof P as A extends K ? never : A]?: Wire<P[A]>;
            }
          : S extends { additionalProperties: infer V }
            ? { readonly [key: string]: Wire<V> }
            : S extends { type: "object" }
              ? { readonly [key: string]: Json }
              : S extends { type: "string" }
                ? string
                : S extends { type: "boolean" }
                  ? boolean
                  : S extends { type: "integer" | "number" }
                    ? number
                    : Json;
const text = { type: "string", pattern: "\\S" } as const;
const idList = { ...list(text), uniqueItems: true };
const bag = { type: "object" } as const;
const number = { type: "number" } as const;
const bool = { type: "boolean" } as const;
const version = { const: 1 } as const;
const engine = {
  engineId: text,
  engineVersion: {
    type: "string",
    pattern:
      "^(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?(\\+[0-9A-Za-z.-]+)?$",
  },
  contractVersion: { type: "integer", minimum: 1 },
} as const;
const evidenceBase = {
  schemaVersion: version,
  ...engine,
  source: text,
  scope: text,
  limitations: text,
};
export const evidenceReferenceSchema = {
  oneOf: [
    object({ ...evidenceBase, kind: choice("integration", "numerical") }),
    object({
      ...evidenceBase,
      kind: choice("physical"),
      target: choice("engine", "application"),
      phenomenon: text,
      dataset: text,
      conditions: text,
      validatedRange: text,
      measurementUncertainty: text,
      criteria: text,
      metrics: text,
      results: text,
    }),
  ],
} as const;
export type EvidenceReference = Wire<typeof evidenceReferenceSchema>;
const evidence = {
  evidence: list(evidenceReferenceSchema),
  physicalValidation: choice("not-established", "not-applicable", "referenced"),
};
function record<
  const K extends string,
  const R extends Fields,
  const O extends Fields = Record<never, never>,
>(kind: K, fields: R, optional?: O) {
  return {
    ...object(
      { kind: { const: kind }, schemaVersion: version, ...fields },
      optional,
    ),
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "urn:simulation-platform:" + kind + ":1",
  } as const;
}
const request = record(
  "RunRequest",
  {
    requestId: text,
    revisionId: text,
    ...engine,
    parameters: bag,
    initialConditions: bag,
    boundaryConditions: bag,
    seed: { type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER },
    settings: bag,
    approvedActions: list(
      object({ actionId: text, approvalId: text, input: bag }),
    ),
  },
  { projectedModel: bag },
);
const diagnostic = record(
  "Diagnostic",
  {
    code: text,
    severity: choice("info", "warning", "error"),
    blocking: bool,
    source: text,
    pointer: { type: "string", pattern: "^(?:/(?:[^~/]|~[01])*)*$" },
    message: text,
  },
  {
    elementId: text,
    value: number,
    unit: text,
    nativeCode: text,
    nativeData: {},
  },
);
const series = { key: text, quantity: text, unit: text, values: list(number) };
const baseSchemas = {
  Project: record("Project", {
    projectId: text,
    metadata: bag,
    revisionIds: idList,
    studyIds: idList,
  }),
  ModelRevision: record(
    "ModelRevision",
    {
      revisionId: text,
      projectId: text,
      domainSchemaId: text,
      domainSchemaVersion: { type: "integer", minimum: 1 },
      componentIds: idList,
      payload: bag,
      assumptions: list(text),
      units: { type: "object", additionalProperties: text },
      editorMetadata: bag,
    },
    { parentRevisionId: text },
  ),
  EngineDescriptor: record("EngineDescriptor", {
    ...engine,
    manifestSource: text,
    schemaSource: text,
    capabilities: idList,
    platformTested: bool,
    fixture: bool,
    ...evidence,
  }),
  RunRequest: request,
  Diagnostic: diagnostic,
  ResultEnvelope: record("ResultEnvelope", {
    ...engine,
    ...evidence,
    requestId: text,
    revisionId: text,
    metadata: bag,
    results: list(
      object(
        { ...series, representation: choice("full-precision") },
        { elementIds: idList },
      ),
    ),
    visualizationSamples: list(
      object({ ...series, representation: choice("sample") }),
    ),
  }),
  RunRecord: record(
    "RunRecord",
    {
      request: { $ref: request.$id },
      status: choice(
        "prepared",
        "running",
        "completed",
        "failed",
        "cancelled",
        "not-converged",
      ),
      usability: choice("unknown", "usable", "limited", "unusable"),
      environment: bag,
      platformVersion: text,
      artifactRefs: idList,
      diagnostics: list({ $ref: diagnostic.$id }),
      ...evidence,
    },
    { nativeRecordRef: text },
  ),
  Study: record("Study", {
    studyId: text,
    projectId: text,
    scenarioIds: idList,
    requestIds: idList,
  }),
} as const;
// F2 adds envelopes around the unchanged F1 wire records.
const count = {
  type: "integer",
  minimum: 0,
  maximum: Number.MAX_SAFE_INTEGER,
} as const;
const positive = { ...count, minimum: 1 } as const;
const digest = { type: "string", pattern: "^[a-f0-9]{64}$" } as const;
const execution = record(
  "ExecutionIntent",
  {
    attemptId: text,
    request: { $ref: request.$id },
    runtimeVersion: engine.engineVersion,
    kernelVersion: engine.engineVersion,
    adapterBuild: text,
    manifestDigest: digest,
    policy: choice("fixed-ticks"),
    nativeContract: choice("2"),
    limits: object({
      steps: positive,
      chunkSteps: positive,
      checkpointEvery: positive,
      timeoutMs: positive,
      cancelGraceMs: positive,
      maxBundleBytes: positive,
    }),
  },
  { parentAttemptId: text },
);
const job = record(
  "JobEvent",
  {
    attemptId: text,
    sequence: count,
    state: choice("queued", "running", "completed", "cancelled", "failed"),
    steps: count,
    simulatedSeconds: { type: "number", minimum: 0 },
    elapsedMs: { type: "number", minimum: 0 },
    diagnostics: list({ $ref: diagnostic.$id }),
  },
  {
    reason: choice(
      "cancelled",
      "timeout",
      "interrupted",
      "worker-error",
      "invalid-output",
      "not-converged",
      "storage-error",
    ),
  },
);
const artifact = record(
  "ArtifactDescriptor",
  {
    artifactId: text,
    attemptId: text,
    role: choice(
      "native-record",
      "results",
      "diagnostics",
      "evidence",
      "trace",
    ),
    mediaType: text,
    byteLength: count,
    sha256: digest,
  },
  { nativeFormat: choice("simengr-run/1") },
);
const bundle = record(
  "RunBundle",
  {
    intent: { $ref: execution.$id },
    revision: { $ref: baseSchemas.ModelRevision.$id },
    descriptor: { $ref: baseSchemas.EngineDescriptor.$id },
    record: { $ref: baseSchemas.RunRecord.$id },
    approvalRef: text,
    events: { ...list({ $ref: job.$id }), minItems: 1 },
    artifacts: list({ $ref: artifact.$id }),
    retiredIds: idList,
  },
  { result: { $ref: baseSchemas.ResultEnvelope.$id } },
);
export const schemas = {
  ...baseSchemas,
  ExecutionIntent: execution,
  JobEvent: job,
  ArtifactDescriptor: artifact,
  RunBundle: bundle,
} as const;
export type Kind = keyof typeof schemas;
export type Project = Wire<typeof schemas.Project>;
export type ModelRevision = Wire<typeof schemas.ModelRevision>;
export type EngineDescriptor = Wire<typeof schemas.EngineDescriptor>;
export type RunRequest = Wire<typeof request>;
export type Diagnostic = Wire<typeof diagnostic>;
export type ResultEnvelope = Wire<typeof schemas.ResultEnvelope>;
export type RunRecord = Omit<
  Wire<typeof schemas.RunRecord>,
  "request" | "diagnostics"
> & {
  readonly request: RunRequest;
  readonly diagnostics: readonly Diagnostic[];
};
export type Study = Wire<typeof schemas.Study>;
export type ExecutionIntent = Omit<Wire<typeof execution>, "request"> & {
  readonly request: RunRequest;
};
export type JobEvent = Omit<Wire<typeof job>, "diagnostics"> & {
  readonly diagnostics: readonly Diagnostic[];
};
export type ArtifactDescriptor = Wire<typeof artifact>;
export type RunBundle = Pick<
  Wire<typeof bundle>,
  "kind" | "schemaVersion" | "approvalRef" | "retiredIds"
> & {
  readonly intent: ExecutionIntent;
  readonly revision: ModelRevision;
  readonly descriptor: EngineDescriptor;
  readonly record: RunRecord;
  readonly events: readonly JobEvent[];
  readonly artifacts: readonly ArtifactDescriptor[];
  readonly result?: ResultEnvelope;
};
export type Records = {
  ExecutionIntent: ExecutionIntent;
  JobEvent: JobEvent;
  ArtifactDescriptor: ArtifactDescriptor;
  RunBundle: RunBundle;
  Project: Project;
  ModelRevision: ModelRevision;
  EngineDescriptor: EngineDescriptor;
  RunRequest: RunRequest;
  Diagnostic: Diagnostic;
  ResultEnvelope: ResultEnvelope;
  RunRecord: RunRecord;
  Study: Study;
};
