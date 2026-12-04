import { describe, expect, it, vi } from "vitest";
import { parseMonitorLine, toCandump } from "../frames";
import { ARM_TIMEOUT_MS, ComfortWriter, checkAction, isBlockedId } from "../guard";
import { findCandidates } from "../learn";
import { SIM_IDS, SimComfortBus } from "../simBus";
import { StnComfortBus, AdapterNotCapableError } from "../stnBus";
import { sanitize } from "../store";
import type { CanBus, CanFrame, LearnedAction } from "../types";
import { Elm327 } from "../../obd/elm327";
import type { Transport } from "../../obd/transport";

const action = (patch: Partial<LearnedAction> = {}): LearnedAction => ({
  id: "a",
  category: "climate",
  label: "Fan up",
  frames: [{ id: 0x351, data: [3, 1] }],
  source: "simulator",
  confirmed: true,
  learnedAt: 0,
  ...patch,
});
const armed = { armed: true, armedAt: 0, recentSends: [] };
const msBus = { kind: "simulator" as const, network: "ms-can" as const };

describe("frames", () => {
  it("parses monitor lines with headers and spaces", () => {
    expect(parseMonitorLine("3A1 01 02 FF", 5)).toEqual({ id: 0x3a1, data: [1, 2, 0xff], t: 5 });
    expect(parseMonitorLine("<RX ERROR")).toBeNull();
    expect(parseMonitorLine("18DAF110 01 02")).toBeNull(); // 29-bit, unsupported
    expect(parseMonitorLine("")).toBeNull();
  });
  it("writes candump text", () => {
    expect(toCandump([{ id: 0x351, data: [3, 1], t: 1500 }])).toBe("(1.500000) mscan 351#0301");
  });
});

describe("guard", () => {
  it("blocks every diagnostic and programming id", () => {
    for (const id of [0x700, 0x7df, 0x7e0, 0x7e8, 0x726, 0x733, 0x7ff, 0x800, -1]) expect(isBlockedId(id)).toBe(true);
    expect(isBlockedId(0x351)).toBe(false);
  });
  it("sends nothing unless armed", () => {
    expect(checkAction(action(), msBus, { armed: false, armedAt: null, recentSends: [] }, 0).ok).toBe(false);
    expect(checkAction(action(), msBus, armed, 0).ok).toBe(true);
  });
  it("disarms itself after the timeout", () => {
    expect(checkAction(action(), msBus, armed, ARM_TIMEOUT_MS + 1).ok).toBe(false);
  });
  it("refuses anything not confirmed on MS-CAN", () => {
    for (const network of ["hs-can", "unknown"] as const) expect(checkAction(action(), { kind: "simulator", network }, armed, 0).ok).toBe(false);
  });
  it("refuses non-comfort categories, blocked ids and too many frames", () => {
    expect(checkAction(action({ category: "engine" as never }), msBus, armed, 0).ok).toBe(false);
    expect(checkAction(action({ frames: [{ id: 0x7e0, data: [2, 0x10, 3] }] }), msBus, armed, 0).ok).toBe(false);
    expect(checkAction(action({ frames: Array(5).fill({ id: 0x351, data: [1] }) }), msBus, armed, 0).ok).toBe(false);
    expect(checkAction(action({ frames: [{ id: 0x351, data: Array(9).fill(0) }] }), msBus, armed, 0).ok).toBe(false);
  });
  it("won't use simulator buttons on the car or the other way round", () => {
    expect(checkAction(action({ source: "simulator" }), { kind: "car", network: "ms-can" }, armed, 0).ok).toBe(false);
    expect(checkAction(action({ source: "car" }), msBus, armed, 0).ok).toBe(false);
  });
  it("rate limits", () => {
    const busy = { ...armed, recentSends: [900, 910, 920, 930, 940, 950] };
    expect(checkAction(action(), msBus, busy, 1000).ok).toBe(false);
    expect(checkAction(action(), msBus, busy, 2000).ok).toBe(true);
  });
  it("ComfortWriter only transmits through the guard", async () => {
    const transmit = vi.fn(async () => {});
    const bus: CanBus = { kind: "simulator", network: "ms-can", open: async () => {}, close: async () => {}, startMonitor: async () => {}, stopMonitor: async () => {}, transmit };
    let now = 0;
    const w = new ComfortWriter(bus, () => now);
    expect((await w.press(action())).ok).toBe(false);
    expect(transmit).not.toHaveBeenCalled();
    w.arm();
    expect((await w.press(action())).ok).toBe(true);
    expect(transmit).toHaveBeenCalledWith({ id: 0x351, data: [3, 1] });
    now = ARM_TIMEOUT_MS + 5000;
    expect((await w.press(action())).ok).toBe(false);
    expect(w.state.armed).toBe(false);
  });
  it("drops unsafe entries from imported files", () => {
    const list = sanitize([action(), action({ frames: [{ id: 0x7df, data: [1] }] }), action({ category: "brakes" as never }), { nonsense: true }]);
    expect(list).toHaveLength(1);
  });
});

describe("learn mode against the simulator", () => {
  function record(bus: SimComfortBus, from: number, to: number, during?: () => void) {
    const frames: CanFrame[] = [];
    void bus.startMonitor((f) => frames.push(f));
    for (let t = from; t <= to; t += 50) {
      clock = t;
      bus.step(t);
      if (during && t === from + 1000) during();
    }
    return frames;
  }
  let clock = 0;

  it("finds the button event, ignores the rolling counter, and replaying it works", async () => {
    const bus = new SimComfortBus(() => clock, false);
    await bus.open();
    const baseline = record(bus, 0, 3000);
    const press = record(bus, 3050, 8000, () => bus.pressPanel("fan-up"));
    expect(bus.climate.fan).toBe(4);

    const cands = findCandidates(baseline, press);
    expect(cands[0].id).toBe(SIM_IDS.climateButton);
    expect(cands[0].kind).toBe("new");
    expect(cands.some((c) => c.id === SIM_IDS.bodyHeartbeat)).toBe(false);
    expect(cands.find((c) => c.id === SIM_IDS.climateStatus)?.changedBytes).toEqual([1]);

    const w = new ComfortWriter(bus, () => clock);
    w.arm();
    const r = await w.press(action({ frames: cands[0].frames.map((data) => ({ id: cands[0].id, data })) }));
    expect(r.ok).toBe(true);
    expect(bus.climate.fan).toBe(5);
  });
});

/** A scripted OBDLink: answers commands like an STN adapter would. */
class FakeStn implements Transport {
  name = "fake OBDLink";
  sent: string[] = [];
  protocol = "33";
  isStn = true;
  private data: ((s: string) => void)[] = [];
  async open() {}
  async close() {}
  onData(h: (s: string) => void) {
    this.data.push(h);
  }
  onClose() {}
  emit(s: string) {
    this.data.forEach((h) => h(s));
  }
  async write(text: string) {
    const cmd = text.trim();
    this.sent.push(cmd);
    queueMicrotask(() => {
      if (cmd === "STI") return this.emit(this.isStn ? "STN2255 v5.10.3\r\r>" : "?\r\r>");
      if (cmd.startsWith("STP") && cmd !== "STPR") this.protocol = cmd.slice(3);
      if (cmd === "STPR") return this.emit(`${this.protocol}\r\r>`);
      if (cmd === "STMA") return this.emit("3A0 01 00 10\r351 03 01\r");
      if (cmd === "") return this.emit("\r>");
      this.emit("OK\r\r>");
    });
  }
}

describe("OBDLink MS-CAN bus", () => {
  it("refuses adapters that aren't OBDLink", async () => {
    const t = new FakeStn();
    t.isStn = false;
    await expect(new StnComfortBus(new Elm327(t), t).open()).rejects.toBeInstanceOf(AdapterNotCapableError);
  });

  it("switches to MS-CAN, monitors, sends with the right header, and restores HS-CAN", async () => {
    const t = new FakeStn();
    const bus = new StnComfortBus(new Elm327(t), t);
    await bus.open();
    expect(bus.network).toBe("ms-can");
    const frames: CanFrame[] = [];
    await bus.startMonitor((f) => frames.push(f));
    await new Promise((r) => setTimeout(r, 5));
    expect(frames.map((f) => f.id)).toEqual([0x3a0, 0x351]);
    await bus.transmit({ id: 0x351, data: [3, 1] });
    expect(t.sent).toContain("ATSH351");
    expect(t.sent).toContain("0301");
    await bus.close();
    expect(t.sent.slice(-1)[0]).toBe("STP33");
    expect(bus.network).toBe("unknown");
  });

  it("won't transmit if the adapter has left MS-CAN", async () => {
    const t = new FakeStn();
    const bus = new StnComfortBus(new Elm327(t), t);
    await bus.open();
    t.protocol = "33";
    await expect(bus.transmit({ id: 0x351, data: [3, 1] })).rejects.toThrow(/not on MS-CAN/);
    expect(t.sent).not.toContain("ATSH351");
  });
});
