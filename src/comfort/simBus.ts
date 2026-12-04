import type { CanBus, CanFrame, Network } from "./types";

/**
 * A fake comfort network (MS-CAN) with a fake climate panel, so learn mode and
 * the screen buttons can be tried without a car.
 *
 * EVERY ID AND BYTE HERE IS MADE UP. Nothing is known about the real 2009 Edge
 * messages. The layout just mimics what such networks commonly look like: a
 * few modules repeating status every 100-500 ms, a counter that never stops
 * changing, and a short event message when a button is pressed.
 */

export const SIM_IDS = {
  /** Fake climate status, every 200 ms: [set temp °F, fan 0-7, mode, flags]. */
  climateStatus: 0x350,
  /** Fake climate button event, only when pressed: [button code, 1 = down / 0 = up]. */
  climateButton: 0x351,
  /** Fake body module heartbeat with a rolling counter, every 100 ms. */
  bodyHeartbeat: 0x3a0,
  /** Fake radio status, every 500 ms. */
  radio: 0x2f0,
} as const;

export type SimButton = "temp-up" | "temp-down" | "fan-up" | "fan-down" | "mode" | "ac" | "recirc" | "defrost" | "rear-defrost";

export const SIM_BUTTON_CODES: Record<SimButton, number> = {
  "temp-up": 0x01,
  "temp-down": 0x02,
  "fan-up": 0x03,
  "fan-down": 0x04,
  mode: 0x05,
  ac: 0x06,
  recirc: 0x07,
  defrost: 0x08,
  "rear-defrost": 0x09,
};

export const SIM_BUTTON_LABELS: Record<SimButton, string> = {
  "temp-up": "Warmer",
  "temp-down": "Cooler",
  "fan-up": "Fan up",
  "fan-down": "Fan down",
  mode: "Airflow mode",
  ac: "A/C",
  recirc: "Recirculate",
  defrost: "Front defrost",
  "rear-defrost": "Rear defrost",
};

export const SIM_MODES = ["Face", "Face + feet", "Feet", "Feet + defrost"] as const;

export interface SimClimate {
  tempF: number;
  fan: number;
  mode: number;
  ac: boolean;
  recirc: boolean;
  defrost: boolean;
  rearDefrost: boolean;
}

export class SimComfortBus implements CanBus {
  readonly kind = "simulator" as const;
  network: Network = "unknown";
  climate: SimClimate = { tempF: 72, fan: 3, mode: 0, ac: true, recirc: false, defrost: false, rearDefrost: false };
  /** Every frame "on the wire", including ones the app sent. Kept short. */
  private onFrame: ((f: CanFrame) => void) | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastT = 0;
  private counter = 0;
  private elapsed = 0;
  private changeListeners = new Set<() => void>();

  constructor(private readonly now: () => number = Date.now, private readonly realtime = true) {}

  onChange(l: () => void): () => void {
    this.changeListeners.add(l);
    return () => this.changeListeners.delete(l);
  }

  async open() {
    this.network = "ms-can";
    this.lastT = this.now();
    if (this.realtime && !this.timer) this.timer = setInterval(() => this.step(this.now()), 50);
  }

  async close() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.onFrame = null;
    this.network = "unknown";
  }

  async startMonitor(onFrame: (f: CanFrame) => void) {
    this.onFrame = onFrame;
  }

  async stopMonitor() {
    this.onFrame = null;
  }

  /** Advance fake time and emit the periodic frames that fall due. */
  step(now: number) {
    const dt = Math.max(0, now - this.lastT);
    this.lastT = now;
    const before = this.elapsed;
    this.elapsed += dt;
    const due = (period: number) => Math.floor(this.elapsed / period) - Math.floor(before / period);
    for (let i = 0; i < due(100); i++) this.emit(SIM_IDS.bodyHeartbeat, [(this.counter = (this.counter + 1) & 0xff), 0x00, 0x10]);
    for (let i = 0; i < due(200); i++) this.emitStatus();
    for (let i = 0; i < due(500); i++) this.emit(SIM_IDS.radio, [0x01, 0x0c, 0x00, 0x00]);
  }

  /** Someone pressed a button on the fake panel itself (what learn mode watches for). */
  pressPanel(button: SimButton) {
    const code = SIM_BUTTON_CODES[button];
    this.emit(SIM_IDS.climateButton, [code, 0x01]);
    this.apply(code);
    this.emit(SIM_IDS.climateButton, [code, 0x00]);
    this.emitStatus();
  }

  async transmit(frame: { id: number; data: number[] }) {
    if (this.network !== "ms-can") throw new Error("Simulator bus is closed");
    this.emit(frame.id, frame.data);
    // The fake panel listens for its own button event, so replaying it works here.
    // On the real car this is exactly what's unknown.
    if (frame.id === SIM_IDS.climateButton && frame.data[1] === 0x01) {
      this.apply(frame.data[0]);
      this.emitStatus();
    }
  }

  private emitStatus() {
    const c = this.climate;
    const flags = (c.ac ? 1 : 0) | (c.recirc ? 2 : 0) | (c.defrost ? 4 : 0) | (c.rearDefrost ? 8 : 0);
    this.emit(SIM_IDS.climateStatus, [c.tempF, c.fan, c.mode, flags]);
  }

  private emit(id: number, data: number[]) {
    this.onFrame?.({ id, data: [...data], t: this.now() });
  }

  private apply(code: number) {
    const c = { ...this.climate };
    switch (code) {
      case 0x01: c.tempF = Math.min(85, c.tempF + 1); break;
      case 0x02: c.tempF = Math.max(60, c.tempF - 1); break;
      case 0x03: c.fan = Math.min(7, c.fan + 1); break;
      case 0x04: c.fan = Math.max(0, c.fan - 1); break;
      case 0x05: c.mode = (c.mode + 1) % SIM_MODES.length; break;
      case 0x06: c.ac = !c.ac; break;
      case 0x07: c.recirc = !c.recirc; break;
      case 0x08: c.defrost = !c.defrost; break;
      case 0x09: c.rearDefrost = !c.rearDefrost; break;
      default: return;
    }
    this.climate = c;
    this.changeListeners.forEach((l) => l());
  }
}
