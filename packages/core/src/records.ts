import type { Kind, Records, ModelRevision, Json } from "@platform/contracts";
import * as validators from "./validators.js";

import { ContractError } from "./error.js";
export { ContractError } from "./error.js";
import { checkExecution } from "./execution-checks.js";

// Inspect own data properties before validation. Never stringify native payloads.
function snapshot(input: unknown): Json {
  let remaining = 100000,
    chars = 4000000;
  function copy(value: unknown, path: string, depth: number): Json {
    if (--remaining < 0 || depth > 64) throw new ContractError("limit", path);
    if (typeof value === "string") {
      if ((chars -= value.length) < 0) throw new ContractError("limit", path);
      return value;
    }
    if (
      value === null ||
      typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value))
    )
      return value;
    if (typeof value !== "object") throw new ContractError("non-json", path);
    const array = Array.isArray(value);
    const proto = Object.getPrototypeOf(value);
    if (
      array
        ? proto !== Array.prototype
        : proto !== Object.prototype && proto !== null
    )
      throw new ContractError("non-json", path);
    const keys = Reflect.ownKeys(value);
    if (keys.length > remaining + 1) throw new ContractError("limit", path);
    if (array && keys.length !== value.length + 1)
      throw new ContractError("sparse-array", path);
    const out: Record<string, Json> = {};
    const items: Json[] = [];
    for (const key of keys) {
      if (
        typeof key !== "string" ||
        key === "__proto__" ||
        key === "constructor" ||
        key === "prototype"
      )
        throw new ContractError("unsafe-key", path);
      if (array && key === "length") continue;
      if ((chars -= key.length) < 0) throw new ContractError("limit", path);
      const child =
        path + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1");
      const d = Object.getOwnPropertyDescriptor(value, key);
      if (!d?.enumerable || !("value" in d))
        throw new ContractError("non-data", child);
      if (array && key !== String(items.length))
        throw new ContractError("array-key", child);
      const result = copy(d.value, child, depth + 1);
      if (array) items.push(result);
      else out[key] = result;
    }
    return array ? Object.freeze(items) : Object.freeze(out);
  }
  return copy(input, "", 0);
}

function unique(ids: readonly string[], path: string) {
  if (new Set(ids).size !== ids.length)
    throw new ContractError("duplicate-id", path);
}
function invariants(record: Records[Kind]) {
  if (
    record.kind === "ExecutionIntent" ||
    record.kind === "ArtifactDescriptor" ||
    record.kind === "JobEvent" ||
    record.kind === "RunBundle"
  ) {
    checkExecution(record, invariants);
    return;
  }
  if (
    record.kind === "RunRecord" &&
    record.status === "not-converged" &&
    record.usability !== "unusable"
  )
    throw new ContractError("nonconverged-usability", "/usability");
  if ("evidence" in record) {
    const engine = record.kind === "RunRecord" ? record.request : record;
    for (const [i, e] of record.evidence.entries()) {
      if (
        e.engineId !== engine.engineId ||
        e.engineVersion !== engine.engineVersion ||
        e.contractVersion !== engine.contractVersion
      )
        throw new ContractError("engine-mismatch", "/evidence/" + i);
    }
    if (
      record.evidence.some((e) => e.kind === "physical") !==
      (record.physicalValidation === "referenced")
    )
      throw new ContractError("physical-evidence", "/physicalValidation");
  }
  if (record.kind === "ResultEnvelope") {
    unique(
      record.results.map((r) => r.key),
      "/results",
    );
    record.results.forEach((r, i) => {
      if (r.elementIds && r.elementIds.length !== r.values.length)
        throw new ContractError("length", "/results/" + i + "/values");
    });
  }
  if (
    record.kind === "ModelRevision" &&
    record.parentRevisionId === record.revisionId
  )
    throw new ContractError("self-parent", "/parentRevisionId");
  if (record.kind === "RunRecord" || record.kind === "RunRequest") {
    const request = record.kind === "RunRecord" ? record.request : record;
    unique(
      request.approvedActions.map((a) => a.actionId),
      record.kind === "RunRecord"
        ? "/request/approvedActions"
        : "/approvedActions",
    );
  }
}
export function parseRecord<K extends Kind>(
  kind: K,
  input: unknown,
): Records[K] {
  if (!Object.hasOwn(validators, kind))
    throw new ContractError("unknown-kind", "/kind");
  const value = snapshot(input);
  if (
    value &&
    typeof value === "object" &&
    "schemaVersion" in value &&
    value.schemaVersion !== 1
  )
    throw new ContractError("unsupported-version", "/schemaVersion");
  const validate = validators[kind];
  if (!validate(value)) {
    const error = validate.errors?.[0];
    throw new ContractError(
      "schema." + (error?.keyword ?? "invalid"),
      error?.instancePath ?? "",
    );
  }
  const record = value as Records[K];
  invariants(record);
  return record;
}

export type RevisionDraft = Omit<
  ModelRevision,
  "kind" | "schemaVersion" | "revisionId" | "parentRevisionId"
>;
// The returned closure owns the history of one linear project lineage.
export function revisionLine(nextId: () => string) {
  const used = new Set<string>(),
    retired = new Set<string>();
  let parent: ModelRevision | undefined;
  return (draft: RevisionDraft): ModelRevision => {
    const fields = snapshot(draft);
    if (!fields || typeof fields !== "object" || Array.isArray(fields))
      throw new ContractError("draft", "");
    for (const key of [
      "kind",
      "schemaVersion",
      "revisionId",
      "parentRevisionId",
    ])
      if (Object.hasOwn(fields, key))
        throw new ContractError("reserved-field", "/" + key);
    const next = parseRecord("ModelRevision", {
      ...fields,
      kind: "ModelRevision",
      schemaVersion: 1,
      revisionId: nextId(),
      ...(parent ? { parentRevisionId: parent.revisionId } : {}),
    });
    if (used.has(next.revisionId))
      throw new ContractError("duplicate-id", "/revisionId");
    if (parent && next.projectId !== parent.projectId)
      throw new ContractError("project-mismatch", "/projectId");
    if (next.componentIds.some((id) => retired.has(id)))
      throw new ContractError("retired-id", "/componentIds");
    const live = new Set(next.componentIds);
    for (const id of parent?.componentIds ?? [])
      if (!live.has(id)) retired.add(id);
    used.add(next.revisionId);
    parent = next;
    return next;
  };
}

// Explicit migration only. Caller supplies a trusted, source-validating converter.
export function migrateRecord<K extends Kind>(
  kind: K,
  input: unknown,
  from: number,
  convert: (source: Json) => unknown,
): Records[K] {
  const source = snapshot(input);
  if (
    from === 1 ||
    !Number.isSafeInteger(from) ||
    !source ||
    typeof source !== "object" ||
    !("schemaVersion" in source) ||
    source.schemaVersion !== from ||
    !("kind" in source) ||
    source.kind !== kind
  )
    throw new ContractError("migration-source", "/schemaVersion");
  return parseRecord(kind, convert(source));
}
