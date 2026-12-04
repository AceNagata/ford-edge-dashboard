import { describe, expect, it } from "vitest";
import { ObdConnection } from "../src/obd/connection";
import { LiveDataSource, type LiveSample } from "../src/obd/live";
import { SimulatedElm327, SIM_VIN, encodeDtc } from "../src/sim/elm-sim";
import type { ScenarioId } from "../src/sim/scenarios";

const fastSim = (scenario: ScenarioId = "healthy") =>
  new SimulatedElm327({ scenario, latencyMs: 0 });

describe("ObdConnection against the simulator", () => {
  it("connects, picks CAN 11/500 and reads the VIN", async () => {
    const conn = new ObdConnection(fastSim());
    await conn.connect();
    expect(conn.state.state).toBe("connected");
    expect(conn.state.info?.carResponding).toBe(true);
    expect(conn.state.info?.elmVersion).toBe("ELM327 v1.5");
    expect(conn.state.info?.protocol).toBe("ISO 15765-4 (CAN 11/500)");
    expect(await conn.readVin()).toBe(SIM_VIN);
    expect(await conn.readBatteryVoltage()).toBeGreaterThan(13.5);
  });

  it("lists supported PIDs across ranges", async () => {
    const conn = new ObdConnection(fastSim());
    await conn.connect();
    const pids = await conn.getSupportedPids();
    expect(pids).toContain("010C");
    expect(pids).toContain("0142");
    expect(pids).not.toContain("010B");
  });

  it("reports trouble codes and clears them", async () => {
    const conn = new ObdConnection(fastSim("lean"));
    await conn.connect();
    expect(await conn.readMonitorStatus()).toEqual({ milOn: true, storedCodes: 2 });
    const text = await conn.sendCommand("03");
    // engine computer with 2 codes + transmission computer with none
    expect(text.split("\n")).toEqual(["430201710174", "4300"]);
    const ff = await conn.query("020200");
    expect(ff[0]).toEqual([0x42, 0x02, 0x00, ...encodeDtc("P0171")]);
    await conn.sendCommand("04");
    expect(await conn.readMonitorStatus()).toEqual({ milOn: false, storedCodes: 0 });
    expect(await conn.query("020200")).toEqual([]);
  });

  it("uses multi-frame for 3+ codes", async () => {
    const sim = fastSim("misfire");
    sim.car.stored.push("P0171");
    const conn = new ObdConnection(sim);
    await conn.connect();
    const [pcm] = await conn.query("03");
    expect(pcm).toEqual([0x43, 3, 0x03, 0x00, 0x03, 0x02, 0x01, 0x71]);
  });

  it("explains when the car is asleep", async () => {
    const conn = new ObdConnection(fastSim("ignitionOff"));
    await conn.connect();
    expect(conn.state.state).toBe("connected");
    expect(conn.state.info?.carResponding).toBe(false);
    expect(conn.state.message).toMatch(/Turn the key to ON/);
  });

  it("reports a lost connection", async () => {
    const sim = fastSim();
    const conn = new ObdConnection(sim);
    await conn.connect();
    sim.simulateDisconnect();
    expect(conn.state.state).toBe("error");
    expect(conn.state.message).toMatch(/Lost the connection/);
  });

  it("works with echo and spaces left on", async () => {
    const sim = fastSim();
    await sim.open();
    const conn = new ObdConnection(sim);
    // talk to it before init: echo and spaces are on after power-up
    expect(await conn.sendCommand("010D")).toMatch(/^41 0D [0-9A-F]{2}$/m);
  });
});

describe("LiveDataSource", () => {
  it("streams decoded samples", async () => {
    const conn = new ObdConnection(fastSim());
    const live = new LiveDataSource(conn);
    live.setPids(["010C", "0105", "0142", "010B"]);
    const got: LiveSample[] = [];
    live.subscribe((s) => got.push(s));
    await live.connect();
    await new Promise((r) => setTimeout(r, 100));
    await live.disconnect();
    const pids = new Set(got.map((s) => s.pid));
    expect(pids).toEqual(new Set(["010C", "0105", "0142"])); // 010B unsupported, skipped
    const rpm = got.find((s) => s.pid === "010C")!;
    expect(rpm.unit).toBe("rpm");
    expect(rpm.value).toBeGreaterThan(500);
  });
});
