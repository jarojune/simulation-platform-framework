import { network, scalar } from "./domains.mjs";
const source = "b7897463acdaf38ade2a0f85f11d79f47050388d";
export function manifest(binding) {
  return {
    kind: "EngineDescriptor",
    schemaVersion: 1,
    engineId: binding.engineId,
    engineVersion: binding.engineVersion,
    contractVersion: binding.contractVersion,
    capabilities: [binding.capability],
    platformTested: false,
    fixture: true,
    manifestSource: "synthetic:" + binding.engineId + "@0.1.0",
    schemaSource:
      "documentary:" +
      source +
      (binding === network ? ":unreleased-model-input" : ":parameters"),
    physicalValidation: "not-established",
    evidence: [],
  };
}
export function output(request, results) {
  const { engineId, engineVersion, contractVersion, requestId, revisionId } =
    request;
  return {
    engineId,
    engineVersion,
    contractVersion,
    requestId,
    revisionId,
    status: "completed",
    results,
    diagnostics: [],
  };
}
const sample = { key: "position", quantity: "length", unit: "m" };
const elapsed = { key: "elapsed", quantity: "time", unit: "s" };
export const precise = 1 + Number.EPSILON;
export const networkSpec = {
  binding: network,
  results: [
    {
      ...sample,
      elements: (revision, request) => ({
        expected: revision.payload.nodes.map((n) => n.id),
        ordered: request.projectedModel.nodeIds,
      }),
    },
  ],
  execute(request) {
    const ids = request.projectedModel.nodeIds;
    return output(request, [
      {
        ...sample,
        representation: "full-precision",
        elementIds: ids,
        values: Float64Array.from(ids, (id) => (id === "a" ? -0 : precise)),
      },
    ]);
  },
};
export const timerSpec = {
  binding: scalar,
  results: [elapsed],
  execute(request) {
    return output(request, [
      {
        ...elapsed,
        representation: "full-precision",
        values: new Float64Array([2.5]),
      },
    ]);
  },
};
