import type {
  Diagnostic,
  EngineDescriptor,
  ModelRevision,
  RunRequest,
  RunRecord,
  ResultEnvelope,
} from "@platform/contracts";
import { ContractError, parseRecord } from "./records.js";
import {
  createPreparer,
  type DomainBinding,
  type UnitPort,
} from "./validation.js";

type Identity = Pick<
  EngineDescriptor,
  "engineId" | "engineVersion" | "contractVersion"
>;
export type Selection = Identity & {
  readonly intent: "fixture" | "production";
  readonly capability: string;
};
function key({ engineId, engineVersion, contractVersion }: Identity) {
  if (
    typeof engineId !== "string" ||
    typeof engineVersion !== "string" ||
    contractVersion !== 2
  )
    throw new ContractError("unsupported-identity", "/contractVersion");
  return JSON.stringify([engineId, engineVersion, contractVersion]);
}
export function createRegistry(manifests: readonly unknown[]) {
  const entries = new Map<string, EngineDescriptor>();
  for (const manifest of manifests) {
    const descriptor = parseRecord("EngineDescriptor", manifest);
    const id = key(descriptor);
    if (entries.has(id))
      throw new ContractError("duplicate-engine", "/engineId");
    entries.set(id, descriptor);
  }
  return Object.freeze({
    select(selection: Selection) {
      const descriptor = entries.get(key(selection));
      if (!descriptor)
        throw new ContractError("unknown-engine", "/engineVersion");
      if (selection.intent !== (descriptor.fixture ? "fixture" : "production"))
        throw new ContractError("intent-mismatch", "/intent");
      if (!descriptor.capabilities.includes(selection.capability))
        throw new ContractError("unsupported-capability", "/capabilities");
      return descriptor;
    },
  });
}

type Declaration = {
  readonly key: string;
  readonly quantity: string;
  readonly unit: string;
};
export type FixtureResult = Declaration & {
  // For element series, derive membership independently of the emitted native order.
  readonly elements?: (
    revision: ModelRevision,
    request: RunRequest,
  ) => {
    readonly expected: readonly string[];
    readonly ordered: readonly string[];
  };
};
type Layout = Declaration & { readonly elementIds?: readonly string[] };
type OutputSeries = Layout & {
  readonly representation: "full-precision";
  readonly values: Float64Array;
};
export type FixtureOutput = Identity &
  Pick<RunRequest, "requestId" | "revisionId"> & {
    readonly status: "completed" | "not-converged" | "failed";
    readonly diagnostics: readonly Diagnostic[];
    readonly results: readonly OutputSeries[];
  };
export interface FixtureAdapterSpec {
  readonly binding: DomainBinding;
  readonly results: readonly FixtureResult[];
  readonly execute: (request: RunRequest) => FixtureOutput;
}
export type FixtureReport = {
  readonly record: RunRecord;
  readonly envelope?: ResultEnvelope;
};

function layout(
  result: FixtureResult,
  revision: ModelRevision,
  request: RunRequest,
): Layout {
  const { key, quantity, unit } = result;
  if (!result.elements) return Object.freeze({ key, quantity, unit });
  const { expected, ordered } = result.elements(revision, request);
  const allowed = new Set(revision.componentIds);
  if (!Array.isArray(expected) || !Array.isArray(ordered))
    throw new ContractError("invalid-element-map", "/results");
  const members = new Set(expected);
  if (
    !expected.length ||
    members.size !== expected.length ||
    ordered.length !== expected.length ||
    new Set(ordered).size !== ordered.length ||
    Array.from(ordered).some((id) => !members.has(id) || !allowed.has(id))
  )
    throw new ContractError("invalid-element-map", "/results");
  return Object.freeze({
    key,
    quantity,
    unit,
    elementIds: Object.freeze([...ordered]),
  });
}

function mapSeries(
  layouts: readonly Layout[],
  native: readonly OutputSeries[],
) {
  if (native.length !== layouts.length)
    throw new ContractError("result-count", "/results");
  const byKey = new Map(native.map((row) => [row.key, row]));
  return layouts.map((decl, i) => {
    const row = byKey.get(decl.key);
    const pointer = "/results/" + i;
    if (
      !row ||
      row.quantity !== decl.quantity ||
      row.unit !== decl.unit ||
      row.representation !== "full-precision"
    )
      throw new ContractError("result-declaration", pointer);
    const ids = decl.elementIds;
    if (
      ids
        ? !Array.isArray(row.elementIds) ||
          row.elementIds.length !== ids.length ||
          ids.some((id, j) => row.elementIds?.[j] !== id)
        : row.elementIds !== undefined
    )
      throw new ContractError("result-elements", pointer);
    if (
      !(row.values instanceof Float64Array) ||
      row.values.length !== (ids?.length ?? 1)
    )
      throw new ContractError("result-values", pointer);
    return {
      ...decl,
      representation: "full-precision",
      values: Array.from(row.values),
    };
  });
}

export function createFixtureAdapter(
  registry: ReturnType<typeof createRegistry>,
  spec: FixtureAdapterSpec,
  port: UnitPort,
) {
  const { binding, execute } = spec;
  if (!binding.fixture) throw new ContractError("fixture-required", "/fixture");
  const descriptor = registry.select({ ...binding, intent: "fixture" });
  const prepare = createPreparer([binding], port);
  const declarations = spec.results.map((r) => Object.freeze({ ...r }));
  if (
    !declarations.length ||
    new Set(declarations.map((r) => r.key)).size !== declarations.length ||
    declarations.some((r) =>
      [r.key, r.quantity, r.unit].some(
        (x) => typeof x !== "string" || !x.trim(),
      ),
    )
  )
    throw new ContractError("invalid-declaration", "/results");
  const {
    engineId,
    engineVersion,
    contractVersion,
    manifestSource,
    schemaSource,
    evidence,
    physicalValidation,
  } = descriptor;
  const provenance = { fixture: true, manifestSource, schemaSource };
  return Object.freeze({
    describe: () => descriptor,
    prepare(raw: unknown, options: Pick<RunRequest, "requestId" | "seed">) {
      const prepared = prepare(raw, descriptor, options);
      if (!prepared.ok) return prepared;
      const { request, revision, diagnostics } = prepared;
      const { requestId, revisionId } = request;
      const layouts = Object.freeze(
        declarations.map((d) => layout(d, revision, request)),
      );
      const indices = new Map(
        layouts.map((row) => [
          row.key,
          new Map(row.elementIds?.map((id, i) => [id, i])),
        ]),
      );
      function nativeIndex(resultKey: string, elementId: string) {
        const index = indices.get(resultKey)?.get(elementId);
        if (index === undefined)
          throw new ContractError("unknown-result-element", "/results");
        return index;
      }
      function map(output: FixtureOutput): FixtureReport {
        if (
          key(output) !== key(descriptor) ||
          output.requestId !== requestId ||
          output.revisionId !== revisionId
        )
          throw new ContractError("stale-output", "/revisionId");
        if (
          !["completed", "failed", "not-converged"].includes(output.status) ||
          !Array.isArray(output.results) ||
          !Array.isArray(output.diagnostics)
        )
          throw new ContractError("invalid-output", "");
        const all = [
          ...diagnostics,
          ...output.diagnostics.map((d) => parseRecord("Diagnostic", d)),
        ];
        const usable =
          output.status === "completed" &&
          !all.some((d) => d.blocking || d.severity === "error");
        const record = parseRecord("RunRecord", {
          kind: "RunRecord",
          schemaVersion: 1,
          request,
          status: output.status,
          usability: usable ? "usable" : "unusable",
          diagnostics: all,
          environment: provenance,
          platformVersion: "0.0.0",
          artifactRefs: [],
          evidence,
          physicalValidation,
        });
        if (!usable) return Object.freeze({ record });
        const envelope = parseRecord("ResultEnvelope", {
          kind: "ResultEnvelope",
          schemaVersion: 1,
          requestId,
          revisionId,
          engineId,
          engineVersion,
          contractVersion,
          metadata: provenance,
          results: mapSeries(layouts, output.results),
          visualizationSamples: [],
          evidence,
          physicalValidation,
        });
        return Object.freeze({ record, envelope });
      }
      return Object.freeze({
        ...prepared,
        layouts,
        nativeIndex,
        map,
        executeFixture: () => map(execute(request)),
      });
    },
  });
}
