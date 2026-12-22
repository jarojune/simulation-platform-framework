import type {
  Diagnostic,
  EngineDescriptor,
  ModelRevision,
  RunRequest,
} from "@platform/contracts";
import { parseRecord, ContractError } from "./records.js";

export type UnitPort = (value: number, from: string, to: string) => number;
export type Convert = (
  value: unknown,
  from: string | undefined,
  to: string,
  pointer: string,
) => number;

export function converter(port: UnitPort): Convert {
  return (value, from, to, pointer) => {
    if (typeof value !== "number" || !Number.isFinite(value))
      throw new ContractError("invalid-number", pointer);
    if (typeof from !== "string" || !from.trim() || !to.trim())
      throw new ContractError("missing-unit", pointer);
    let result: number;
    try {
      result = port(value, from, to);
    } catch (error) {
      if (error instanceof ContractError)
        throw new ContractError(error.code, pointer);
      throw error;
    }
    if (!Number.isFinite(result))
      throw new ContractError("conversion-overflow", pointer);
    return result;
  };
}

type Identity = Pick<
  EngineDescriptor,
  "engineId" | "engineVersion" | "contractVersion" | "fixture"
>;
type DomainInput = Pick<
  ModelRevision,
  "payload" | "units" | "assumptions" | "componentIds"
>;
type Projection = Pick<
  RunRequest,
  | "parameters"
  | "projectedModel"
  | "initialConditions"
  | "boundaryConditions"
  | "settings"
  | "approvedActions"
>;
type Issues = readonly Diagnostic[];
export interface DomainBinding extends Identity {
  readonly domainSchemaId: string;
  readonly domainSchemaVersion: number;
  readonly capability: string;
  readonly validate: (input: DomainInput) => Issues;
  readonly project: (input: DomainInput, convert: Convert) => Projection;
  readonly checkParameters: (request: RunRequest) => Issues;
  readonly checkEnvelope?: (request: RunRequest) => Issues;
}
export type Preparation =
  | { readonly ok: false; readonly diagnostics: Issues }
  | {
      readonly ok: true;
      readonly diagnostics: Issues;
      readonly request: RunRequest;
      readonly revision: ModelRevision;
      readonly descriptor: EngineDescriptor;
    };

function issue(
  code: string,
  pointer: string,
  message: string,
  blocking = true,
): Diagnostic {
  return parseRecord("Diagnostic", {
    kind: "Diagnostic",
    schemaVersion: 1,
    source: "platform",
    code,
    pointer,
    message,
    blocking,
    severity: blocking ? "error" : "warning",
  });
}

// Bindings are trusted local code. Imported records can select only an exact registered pair.
export function createPreparer(
  bindings: readonly DomainBinding[],
  port: UnitPort,
) {
  const key = (id: string, version: number, engine: Identity) =>
    JSON.stringify([
      id,
      version,
      engine.engineId,
      engine.engineVersion,
      engine.contractVersion,
      engine.fixture,
    ]);
  const registered = new Map<string, DomainBinding>();
  const domains = new Set<string>();
  for (const binding of bindings) {
    const id = key(
      binding.domainSchemaId,
      binding.domainSchemaVersion,
      binding,
    );
    if (registered.has(id))
      throw new ContractError("duplicate-binding", "/domainSchemaId");
    registered.set(id, Object.freeze({ ...binding }));
    domains.add(
      JSON.stringify([binding.domainSchemaId, binding.domainSchemaVersion]),
    );
  }
  const convert = converter(port);
  return (
    rawRevision: unknown,
    rawEngine: unknown,
    options: Pick<RunRequest, "requestId" | "seed">,
  ): Preparation => {
    const diagnostics: Diagnostic[] = [];
    function append(items: Issues) {
      for (const item of items)
        diagnostics.push(parseRecord("Diagnostic", item));
      return diagnostics.some((d) => d.blocking || d.severity === "error");
    }
    function stop(reason?: Diagnostic): Preparation {
      if (reason) diagnostics.push(reason);
      return Object.freeze({
        ok: false,
        diagnostics: Object.freeze(diagnostics),
      });
    }
    try {
      const revision = parseRecord("ModelRevision", rawRevision);
      const descriptor = parseRecord("EngineDescriptor", rawEngine);
      const {
        domainSchemaId,
        domainSchemaVersion,
        payload,
        units,
        componentIds,
        assumptions,
        revisionId,
      } = revision;
      if (!domains.has(JSON.stringify([domainSchemaId, domainSchemaVersion])))
        return stop(
          issue(
            "unsupported-domain",
            "/domainSchemaId",
            "No validator for this domain schema and version.",
          ),
        );
      const binding = registered.get(
        key(domainSchemaId, domainSchemaVersion, descriptor),
      );
      if (!binding)
        return stop(
          issue(
            "unsupported-binding",
            "/engineId",
            "No projection for this exact domain and engine identity.",
          ),
        );
      const input = Object.freeze({
        payload,
        units,
        componentIds,
        assumptions,
      });
      if (append(binding.validate(input))) return stop();
      const projected = binding.project(input, convert);
      if (!descriptor.capabilities.includes(binding.capability))
        return stop(
          issue(
            "missing-capability",
            "/capabilities",
            "Required capability: " + binding.capability,
          ),
        );
      const { engineId, engineVersion, contractVersion } = descriptor;
      const request = parseRecord("RunRequest", {
        ...projected,
        kind: "RunRequest",
        schemaVersion: 1,
        engineId,
        engineVersion,
        contractVersion,
        revisionId,
        requestId: options.requestId,
        seed: options.seed,
      });
      if (append(binding.checkParameters(request))) return stop();
      if (binding.checkEnvelope) {
        if (append(binding.checkEnvelope(request))) return stop();
      } else
        diagnostics.push(
          issue(
            "envelope-unchecked",
            "",
            "No envelope check is available for this binding.",
            false,
          ),
        );
      return Object.freeze({
        ok: true,
        request,
        revision,
        descriptor,
        diagnostics: Object.freeze(diagnostics),
      });
    } catch (error) {
      if (error instanceof ContractError)
        return stop(issue(error.code, error.pointer, error.message));
      throw error;
    }
  };
}
