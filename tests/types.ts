// Compile as a consumer against the public declarations, without package source imports.
import type {
  Project,
  EngineDescriptor,
  ModelRevision,
  RunRecord,
  Diagnostic,
  RunRequest,
  ResultEnvelope,
  Study,
} from "@platform/contracts";
import { parseRecord, revisionLine } from "@platform/core";
const input: unknown = {};
const project: Project = parseRecord("Project", input);
const descriptor: EngineDescriptor = parseRecord("EngineDescriptor", input);
const record: RunRecord = parseRecord("RunRecord", input);
const revision: ModelRevision = revisionLine(() => "r")({
  projectId: project.projectId,
  componentIds: [],
  domainSchemaId: "demo",
  domainSchemaVersion: 1,
  payload: {},
  editorMetadata: {},
  assumptions: [],
  units: {},
});
const request: RunRequest = record.request;
const diagnostic: Diagnostic | undefined = record.diagnostics[0];
const result: ResultEnvelope = parseRecord("ResultEnvelope", input);
const study: Study = parseRecord("Study", input);
const version: 1 = project.schemaVersion;
const kind: "Project" = project.kind;
const unit: string | undefined = revision.units["length"];
const value: number | undefined = result.results[0]?.values[0];
const blocked: boolean | undefined = diagnostic?.blocking;
const scenario: string | undefined = study.scenarioIds[0];
for (const ref of descriptor.evidence) {
  if (ref.kind === "physical") {
    const dataset: string = ref.dataset;
  }
}
// @ts-expect-error caller cannot mutate requests
request.parameters["x"] = 3;
// @ts-expect-error revisions are deeply readonly
revision.componentIds.push("new");
// @ts-expect-error no unchecked extra properties
project.unknown;
// @ts-expect-error missing required project metadata
const invalid: Project = {
  kind: "Project",
  schemaVersion: 1,
  projectId: "p",
  revisionIds: [],
  studyIds: [],
};
import {
  createPreparer,
  type DomainBinding,
  type UnitPort,
} from "@platform/core";
declare const binding: DomainBinding;
declare const unitPort: UnitPort;
const resultOfPreparation = createPreparer([binding], unitPort)(
  revision,
  descriptor,
  { requestId: "q", seed: 1 },
);
if (resultOfPreparation.ok) {
  const prepared: RunRequest = resultOfPreparation.request;
} else {
  // @ts-expect-error a refused preparation exposes diagnostics only
  resultOfPreparation.request;
}
import {
  createRegistry,
  createFixtureAdapter,
  type FixtureAdapterSpec,
  type FixtureReport,
} from "@platform/core";
declare const spec: FixtureAdapterSpec;
const adapter = createFixtureAdapter(
  createRegistry([descriptor]),
  spec,
  unitPort,
);
const job = adapter.prepare(revision, { requestId: "q", seed: 0 });
if (job.ok) {
  const idx: number = job.nativeIndex("length", "a");
  const report: FixtureReport = job.executeFixture();
  // @ts-expect-error a fixture can return a record without an envelope
  const envelope: ResultEnvelope = report.envelope;
} else {
  // @ts-expect-error a refused job cannot be executed
  job.executeFixture();
}
import type { RunStore, ApprovalPort, ExecutionPort } from "@platform/core";
declare const store: RunStore;
declare const approvals: ApprovalPort;
declare const executor: ExecutionPort;
const intent = parseRecord("ExecutionIntent", input);
const bundle = parseRecord("RunBundle", input);
const approval = await approvals.authorize(intent);
if (approval) {
  await store.create(approval.intent, approval.approvalRef, {
    intent,
    revision: bundle.revision,
    descriptor: bundle.descriptor,
    diagnostics: [],
  });
  await executor.start(approval, (event) => store.append(event));
}
await executor.start(
  // @ts-expect-error an imported approval reference cannot authorize execution
  { intent: bundle.intent, approvalRef: bundle.approvalRef },
  async () => {},
);
// @ts-expect-error frozen intent
intent.limits.steps = 1;
