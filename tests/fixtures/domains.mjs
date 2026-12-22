import { convert, lookupUnit, dimEquals } from "@simengr/kernel";
import { ContractError } from "@platform/core";

// Only the fixture adapter depends on the published kernel. No solver is involved.
const supported = new Set(["m", "km", "cm", "mm", "ft", "s", "ms"]);
export function kernelUnits(value, from, to) {
  if (!supported.has(from) || !supported.has(to))
    throw new ContractError("unsupported-unit", "");
  const a = lookupUnit(from),
    b = lookupUnit(to);
  if (!a || !b) throw new ContractError("unknown-unit", "");
  if (!dimEquals(a.dimension, b.dimension))
    throw new ContractError("dimension-mismatch", "");
  return convert(value, a, b);
}
function diagnostic(code, pointer, extra = {}) {
  return {
    kind: "Diagnostic",
    schemaVersion: 1,
    source: "synthetic",
    severity: "error",
    blocking: true,
    code,
    pointer,
    message: code,
    ...extra,
  };
}
function exact(obj, keys) {
  return (
    obj !== null &&
    typeof obj === "object" &&
    !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length &&
    keys.every((k) => Object.hasOwn(obj, k))
  );
}
const base = {
  engineVersion: "0.1.0",
  contractVersion: 2,
  fixture: true,
  domainSchemaVersion: 1,
};
const empty = () => ({
  settings: {},
  initialConditions: {},
  boundaryConditions: {},
  approvedActions: [],
});
export const scalar = {
  ...base,
  domainSchemaId: "fixture.duration",
  engineId: "fixture.timer",
  capability: "parameters",
  validate({ componentIds, payload, units, assumptions }) {
    if (
      componentIds.length ||
      !exact(payload, ["duration"]) ||
      !exact(units, ["duration"])
    )
      return [diagnostic("duration-schema", "/payload")];
    return assumptions.includes("constant rate")
      ? []
      : [diagnostic("missing-assumption", "/assumptions")];
  },
  project({ payload, units }, convert) {
    return {
      ...empty(),
      parameters: {
        duration: convert(
          payload.duration,
          units.duration,
          "s",
          "/payload/duration",
        ),
      },
    };
  },
  checkParameters({ parameters }) {
    return exact(parameters, ["duration"]) &&
      Number.isFinite(parameters.duration) &&
      parameters.duration > 0 &&
      parameters.duration <= 1000
      ? []
      : [diagnostic("duration-range", "/parameters/duration")];
  },
  checkEnvelope({ parameters }) {
    return parameters.duration <= 100
      ? []
      : [
          diagnostic("outside-envelope", "/parameters/duration", {
            severity: "warning",
            blocking: false,
            value: parameters.duration,
            unit: "s",
            nativeCode: "TIME_LIMIT",
            nativeData: { upper: 100 },
          }),
        ];
  },
};

// A synthetic connected undirected network. These rules belong only to this fixture.
export const network = {
  ...base,
  domainSchemaId: "fixture.network",
  engineId: "fixture.network-model",
  capability: "structured-model",
  validate({ payload, componentIds, units, assumptions }) {
    const { nodes, edges } = payload;
    if (
      !exact(payload, ["nodes", "edges"]) ||
      !Array.isArray(nodes) ||
      !Array.isArray(edges) ||
      nodes.length < 2 ||
      !exact(units, ["length"]) ||
      !nodes.every((n) => exact(n, ["id"])) ||
      !edges.every((e) => exact(e, ["id", "from", "to", "length"]))
    )
      return [diagnostic("network-schema", "/payload")];
    if (!assumptions.includes("fixed geometry"))
      return [diagnostic("missing-assumption", "/assumptions")];
    const ids = new Set([...nodes, ...edges].map((row) => row.id));
    if (ids.size !== nodes.length + edges.length)
      return [diagnostic("duplicate-id", "/payload")];
    if (
      ids.size !== componentIds.length ||
      componentIds.some((id) => !ids.has(id))
    )
      return [diagnostic("component-mismatch", "/componentIds")];
    const neighbors = new Map(nodes.map((n) => [n.id, []]));
    for (const [i, e] of edges.entries()) {
      const pointer = "/payload/edges/" + i;
      if (!neighbors.has(e.from) || !neighbors.has(e.to))
        return [diagnostic("dangling-id", pointer, { elementId: e.id })];
      if (e.from === e.to)
        return [diagnostic("self-loop", pointer, { elementId: e.id })];
      neighbors.get(e.from).push(e.to);
      neighbors.get(e.to).push(e.from);
    }
    const visited = new Set([nodes[0].id]);
    for (const id of visited)
      for (const next of neighbors.get(id)) visited.add(next);
    return visited.size === nodes.length
      ? []
      : [diagnostic("disconnected", "/payload/nodes")];
  },
  project({ payload, units }, convert) {
    const nodeIds = payload.nodes.map((n) => n.id);
    const index = new Map(nodeIds.map((id, i) => [id, i]));
    const edges = payload.edges.map((e, i) => ({
      id: e.id,
      from: index.get(e.from),
      to: index.get(e.to),
      length: convert(
        e.length,
        units.length,
        "m",
        "/payload/edges/" + i + "/length",
      ),
    }));
    return { ...empty(), parameters: {}, projectedModel: { nodeIds, edges } };
  },
  checkParameters({ projectedModel }) {
    return projectedModel.edges.flatMap((e, i) =>
      e.length > 0
        ? []
        : [
            diagnostic(
              "length-range",
              "/projectedModel/edges/" + i + "/length",
              { elementId: e.id },
            ),
          ],
    );
  },
  checkEnvelope({ projectedModel }) {
    return projectedModel.edges.flatMap((e, i) =>
      e.length <= 10000
        ? []
        : [
            diagnostic(
              "unsupported-length",
              "/projectedModel/edges/" + i + "/length",
              { elementId: e.id, value: e.length, unit: "m" },
            ),
          ],
    );
  },
};
