import { scalar, network } from "./domains.mjs";
export const duration = {
  kind: "ModelRevision",
  schemaVersion: 1,
  projectId: "p",
  revisionId: "r",
  domainSchemaId: scalar.domainSchemaId,
  domainSchemaVersion: 1,
  units: { duration: "ms" },
  payload: { duration: 1250 },
  assumptions: ["constant rate"],
  componentIds: [],
  editorMetadata: { secretLabel: "editor only" },
};
export function graph() {
  return {
    ...duration,
    domainSchemaId: network.domainSchemaId,
    units: { length: "km" },
    payload: {
      nodes: [{ id: "a" }, { id: "b" }],
      edges: [{ id: "ab", from: "a", to: "b", length: 1.25 }],
    },
    assumptions: ["fixed geometry"],
    componentIds: ["a", "b", "ab"],
  };
}
