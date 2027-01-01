import { thermalNetwork } from "@simengr/thermal-network";
import { createDriver } from "@simengr/runtime";
export function direct(params) {
  const driver = createDriver(thermalNetwork, {
    params: { ...params },
    seed: 1,
  });
  driver.startRecording({ every: 10 });
  const frames = Array.from({ length: 10 }, (_, i) => ({
    ...structuredClone(driver.tick(10, false)),
    step: (i + 1) * 10,
  }));
  return {
    frames,
    dt: driver.timestep,
    nativeRecord: JSON.stringify(driver.stopRecording()),
  };
}
