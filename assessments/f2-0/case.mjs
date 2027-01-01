import { thermalNetwork as engine } from "@simengr/thermal-network";
import { createDriver, parseRunRecord, replay } from "@simengr/runtime";
const params = {
  layout: 0,
  TA: 360,
  TB: 280,
  TC: 300,
  CA: 4184,
  CB: 4184,
  CC: 4184,
  G: 10,
};
export function probe() {
  const driver = createDriver(engine, { params: { ...params }, seed: 1 });
  if (
    engine.manifest.id !== "thermal-network" ||
    engine.manifest.contract !== "2" ||
    engine.manifest.version !== "0.2.1" ||
    Object.keys(driver.params).length !== 8 ||
    Object.entries(params).some(([k, v]) => driver.params[k] !== v)
  )
    throw Error("Unexpected T1 manifest or effective settings");
  driver.startRecording({ every: 10 });
  const frames = [];
  for (let step = 10; step <= 100; step += 10) {
    const frame = driver.tick(10, false);
    frames.push({ step, obs: frame.obs, diagnostics: frame.diagnostics });
  }
  const raw = JSON.stringify(driver.stopRecording());
  const record = parseRunRecord(raw);
  const result = replay(engine, record);
  if (
    record.format !== "simengr-run/1" ||
    record.steps !== 100 ||
    !result.matched ||
    result.compared !== 11
  )
    throw Error("Unexpected native replay");
  for (const [i, checkpoint] of record.checkpoints.entries()) {
    if (checkpoint.step !== i * 10) throw Error("Checkpoint interval changed");
    if (
      i > 0 &&
      Object.entries(frames[i - 1].obs).some(
        ([k, v]) => !Object.is(v, checkpoint.obs[k]),
      )
    )
      throw Error("Checkpoint differs from frame");
  }
  const altered = JSON.parse(raw);
  altered.checkpoints[5].obs.TA += 1;
  const mismatch = replay(engine, altered).difference;
  if (mismatch?.step !== 50 || mismatch.key !== "TA")
    throw Error("Altered checkpoint escaped detection");
  return {
    raw,
    frames,
    compared: result.compared,
    cover: typeof driver.cover === "function",
  };
}
