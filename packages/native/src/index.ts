import { checkManifest, getQuantity } from "@simengr/kernel";
import { createDriver, parseRunRecord, replay } from "@simengr/runtime";
import { thermalNetwork as engine } from "@simengr/thermal-network";
import {
  ContractError,
  createPreparer,
  createRegistry,
  parseRecord,
  type ApprovalPort,
} from "@platform/core";

const manifest = engine.manifest;
const identity = {
  engineId: "thermal-network",
  engineVersion: "0.2.1",
  contractVersion: 2,
};
export const thermalBuild = Object.freeze({
  runtimeVersion: "0.2.1",
  kernelVersion: "0.4.1",
  adapterBuild: "thermal-pair/1",
  nativeContract: "2",
  manifestDigest:
    "fb6faf1ec2019b39a4d580dec9c439c96ec044f1e07eeb5d1aa3cdc1c5f1e130",
});
const evidence = {
  physicalValidation: "not-established",
  evidence: [
    {
      kind: "integration",
      schemaVersion: 1,
      ...identity,
      source: "tests/thermal.test.mjs",
      scope: "T1 direct driver comparison",
      limitations: "Same-host scalar integration only",
    },
  ],
};
const source = "@simengr/thermal-network@0.2.1/thermalNetwork";
const registry = createRegistry([
  {
    kind: "EngineDescriptor",
    schemaVersion: 1,
    ...identity,
    ...evidence,
    manifestSource: source + ".manifest",
    schemaSource: source + ".params",
    capabilities: ["tick"],
    fixture: false,
    platformTested: true,
  },
]);

async function checkBuild() {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(manifest)),
  );
  const digest = Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  if (
    manifest.id !== identity.engineId ||
    manifest.version !== identity.engineVersion ||
    manifest.contract !== "2" ||
    checkManifest(engine).length ||
    digest !== thermalBuild.manifestDigest
  )
    throw new ContractError("unexpected-manifest", "/manifestDigest");
}

function parameters(input: Record<string, unknown>) {
  const params: Record<string, number> = {};
  for (const [key, rule] of Object.entries(engine.params)) {
    const value = input[key];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < rule.min ||
      value > rule.max ||
      (key === "layout" && !Object.is(value, 0))
    )
      throw new ContractError(
        "invalid-parameter",
        "/request/parameters/" + key,
      );
    params[key] = value;
  }
  if (Object.keys(input).length !== Object.keys(params).length)
    throw new ContractError("unknown-parameter", "/request/parameters");
  return params;
}

type ThermalFrame = ReturnType<ReturnType<typeof createDriver>["tick"]> & {
  step: number;
};
export async function runThermalPair(
  input: unknown,
  host: ApprovalPort,
  checkpoint?: (frame: ThermalFrame) => Promise<void>,
) {
  const intent = parseRecord("ExecutionIntent", input);
  const { request, limits } = intent;
  const descriptor = registry.select({
    ...request,
    intent: "production",
    capability: "tick",
  });
  for (const [key, value] of Object.entries(thermalBuild))
    if (Reflect.get(intent, key) !== value)
      throw new ContractError("wrong-build", "/" + key);
  if (
    limits.steps !== 100 ||
    limits.chunkSteps !== 10 ||
    limits.checkpointEvery !== 10 ||
    request.seed !== 1 ||
    request.approvedActions.length ||
    request.projectedModel !== undefined ||
    [
      request.settings,
      request.initialConditions,
      request.boundaryConditions,
    ].some((b) => Object.keys(b).length)
  )
    throw new ContractError("unsupported-policy", "/request");
  const params = parameters(request.parameters);
  await checkBuild();
  const approval = await host.authorize(intent);
  if (
    approval?.intent !== intent ||
    typeof approval.grant !== "symbol" ||
    !approval.approvalRef?.trim()
  )
    throw new ContractError("approval-required", "/attemptId");
  const driver = createDriver(engine, {
    params: { ...params },
    seed: request.seed,
  });
  function verify(actual: Record<string, number>) {
    if (
      Object.keys(params).length !== Object.keys(actual).length ||
      Object.entries(params).some(
        ([key, value]) => !Object.is(actual[key], value),
      )
    )
      throw new ContractError(
        "effective-input-mismatch",
        "/request/parameters",
      );
  }
  verify(driver.params);
  driver.startRecording({ every: limits.checkpointEvery });
  const frames: ThermalFrame[] = [];
  let time = 0;
  for (let step = 10; step <= limits.steps; step += 10) {
    const frame = structuredClone(driver.tick(10, false));
    verify(frame.params);
    if (
      frame.seed !== request.seed ||
      frame.inputs !== null ||
      frame.steps !== 10 ||
      frame.seq !== frames.length ||
      Object.keys(frame.obs).length !== manifest.observables.length ||
      !(frame.obs.t! > time)
    )
      throw new ContractError("invalid-frame", "/frames/" + frames.length);
    time = frame.obs.t!;
    const chunk = { ...frame, step };
    frames.push(chunk);
    if (checkpoint) await checkpoint(structuredClone(chunk));
    if (frame.diagnostics.some((d) => d.severity === "error")) break;
  }
  const nativeRecord = JSON.stringify(driver.stopRecording());
  const diagnostics = frames.flatMap((f) =>
    f.diagnostics.map((d) => ({ ...d, step: f.step })),
  );
  if (diagnostics.some((d) => d.severity === "error"))
    return {
      intent,
      descriptor,
      nativeRecord,
      frames,
      diagnostics,
      status: "failed" as const,
    };
  const results = manifest.observables.map(({ key, quantity, unit }) => {
    const si = quantity
      ? getQuantity(quantity)?.siUnit
      : (unit ?? (["layout", "thermoAt"].includes(key) ? "1" : undefined));
    if (!si) throw new ContractError("missing-unit", "/results/" + key);
    return {
      key,
      quantity: quantity ?? (key === "dU" ? "energy" : "code"),
      unit: si,
      representation: "full-precision",
      values: frames.map((f) => f.obs[key]),
    };
  });
  const result = parseRecord("ResultEnvelope", {
    kind: "ResultEnvelope",
    schemaVersion: 1,
    ...identity,
    ...evidence,
    requestId: request.requestId,
    revisionId: request.revisionId,
    metadata: {
      attemptId: intent.attemptId,
      ...thermalBuild,
      dt: driver.timestep,
      timeUnit: "s",
      policy: intent.policy,
      steps: limits.steps,
      achievedTime: time,
      ledgers: manifest.ledgers,
    },
    results,
    visualizationSamples: [],
  });
  return {
    intent,
    descriptor,
    nativeRecord,
    frames,
    diagnostics,
    status: "completed" as const,
    result,
  };
}

const prepare = createPreparer(
  [
    {
      ...identity,
      fixture: false,
      domainSchemaId: "thermal-pair",
      domainSchemaVersion: 1,
      capability: "tick",
      validate({ payload, units, componentIds }) {
        parameters(payload);
        if (
          componentIds.length !== 3 ||
          !["A", "B", "C"].every((id) => componentIds.includes(id))
        )
          throw new ContractError("invalid-bodies", "/componentIds");
        if (Object.keys(units).length !== Object.keys(engine.params).length)
          throw new ContractError("invalid-units", "/units");
        for (const [key, rule] of Object.entries(engine.params)) {
          if (units[key] !== (rule.unit ?? "1"))
            throw new ContractError("invalid-unit", "/units/" + key);
        }
        return [];
      },
      project({ payload }) {
        return {
          parameters: payload,
          settings: {},
          initialConditions: {},
          boundaryConditions: {},
          approvedActions: [],
        };
      },
      checkParameters() {
        return [];
      },
    },
  ],
  () => {
    throw new ContractError("conversion-unsupported", "/units");
  },
);
export function prepareThermalPair(revision: unknown, requestId: string) {
  return prepare(
    revision,
    registry.select({ ...identity, intent: "production", capability: "tick" }),
    { requestId, seed: 1 },
  );
}

// Only the fixed T1 profile may reach the synchronous upstream replayer.
// Validate against the independently recorded approved run before executing.
export function replayThermalPair(source: string, fresh: string) {
  if (typeof replay !== "function") throw Error("native-replay-unavailable");
  const record = parseRunRecord(source);
  const reference = parseRunRecord(fresh);
  if (
    record.format !== "simengr-run/1" ||
    record.engine !== identity.engineId ||
    record.version !== identity.engineVersion ||
    record.contract !== "2" ||
    record.model !== undefined ||
    record.start !== undefined ||
    record.events.length ||
    record.seed !== 1 ||
    record.steps !== 100 ||
    record.every !== 10 ||
    record.checkpoints.length !== 11 ||
    record.checkpoints.some((cp, i) => cp.step !== i * 10) ||
    Object.keys(record.params).length !== 8 ||
    Object.entries(parameters(record.params)).some(
      ([key, value]) => !Object.is(reference.params[key], value),
    )
  )
    throw Error("unsupported-replay");
  const result = replay(engine, record);
  if (JSON.stringify(result.record) !== fresh)
    throw Error("native-driver-disagreement");
  const d = result.difference;
  return {
    matched: result.matched,
    compared: result.compared,
    difference: d
      ? {
          step: d.step,
          key: d.key,
          expected: d.recorded ?? null,
          actual: d.replayed ?? null,
        }
      : null,
  };
}
