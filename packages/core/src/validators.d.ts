// Generated ESM implementation is written to dist by scripts/validators.mjs.
type Validator = {
  (value: unknown): boolean;
  errors?: readonly { instancePath: string; keyword: string }[] | null;
};
export const Project: Validator,
  ModelRevision: Validator,
  EngineDescriptor: Validator,
  RunRequest: Validator,
  Diagnostic: Validator,
  ResultEnvelope: Validator,
  RunRecord: Validator,
  Study: Validator;
export const ExecutionIntent: Validator,
  JobEvent: Validator,
  ArtifactDescriptor: Validator,
  RunBundle: Validator;
