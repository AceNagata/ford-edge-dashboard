import type { Transport } from "../obd/transport";
import { SimulatedCar, type CarState } from "./car";
import type { ScenarioId } from "./scenarios";

/**
 * A fake ELM327 adapter plugged into a fake 2009 Ford Edge. It implements the
 * same Transport interface as the Bluetooth adapter and answers text exactly
 * like a real ELM327 would (echo, spaces, "SEARCHING...", multi-frame lines,
 * "NO DATA", the ">" prompt), so the whole app can be exercised without a car.
 *
 * Not modelled yet: CAN headers (ATH1 is accepted but ignored), the
 * transmission computer answering live data, codes coming back after clearing.
 */

/** Fake VIN, deliberately not a real vehicle. 17 characters. */
export const SIM_VIN = "SIMULATEDFORDEDGE";

const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const word = (v: number) => {
  const w = Math.max(0, Math.min(0xffff, Math.round(v)));
  return [w >> 8, w & 0xff];
};
const pctByte = (p: number) => clampByte((p * 255) / 100);
const trimByte = (t: number) => clampByte((t * 128) / 100 + 128);

/** How each PID is encoded from the car's state (inverse of src/obd/pids.ts). */
const ENCODERS: Record<number, (s: CarState) => number[]> = {
  0x04: (s) => [pctByte(s.loadPct)],
  0x05: (s) => [clampByte(s.coolantC + 40)],
  0x06: (s) => [trimByte(s.stft[0])],
  0x07: (s) => [trimByte(s.ltft[0])],
  0x08: (s) => [trimByte(s.stft[1])],
  0x09: (s) => [trimByte(s.ltft[1])],
  0x0c: (s) => word(s.rpm * 4),
  0x0d: (s) => [clampByte(s.speedKmh)],
  0x0e: (s) => [clampByte((s.timingDeg + 64) * 2)],
  0x0f: (s) => [clampByte(s.intakeC + 40)],
  0x10: (s) => word(s.mafGs * 100),
  0x11: (s) => [pctByte(s.throttlePct)],
  0x13: () => [0x33], // B1S1, B1S2, B2S1, B2S2
  0x14: (s) => [clampByte(s.o2[0] * 200), trimByte(s.stft[0])],
  0x15: (s) => [clampByte(s.o2[1] * 200), 0xff],
  0x18: (s) => [clampByte(s.o2[2] * 200), trimByte(s.stft[1])],
  0x19: (s) => [clampByte(s.o2[3] * 200), 0xff],
  0x1f: (s) => word(s.runTimeS),
  0x21: (s) => word(s.distWithMilKm),
  0x2f: (s) => [pctByte(s.fuelPct)],
  0x31: (s) => word(s.distSinceClearKm),
  0x33: (s) => [clampByte(s.baroKpa)],
  0x42: (s) => word(s.voltage * 1000),
  0x43: (s) => word((s.loadPct * 255) / 100),
  0x44: (s) => word(s.lambdaCmd * 32768),
  0x45: (s) => [pctByte(Math.max(0, s.throttlePct - 11))],
  0x46: (s) => [clampByte(s.ambientC + 40)],
  0x47: (s) => [pctByte(s.throttlePct * 0.98)],
  0x49: (s) => [pctByte(15 + s.pedalPct * 0.8)],
  0x4a: (s) => [pctByte(8 + s.pedalPct * 0.4)],
  0x4c: (s) => [pctByte(Math.max(0, s.throttlePct - 1))],
};

/**
 * PIDs our fake Edge reports as supported. GUESS: modelled on what a 2009 Ford
 * PCM typically lists, trimmed to what the simulator can answer. Notably no
 * manifold pressure (010B, the 3.5L uses a MAF) and no oil temperature (015C).
 */
const SUPPORTED_MODE1 = [0x01, ...Object.keys(ENCODERS).map(Number)];
/** PIDs available in the freeze frame (mode 02). */
const FREEZE_PIDS = [0x02, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11];

/** Build a "supported PIDs" bitmap for the range starting at `base` (0x00, 0x20, ...). */
export function supportedBitmap(pids: number[], base: number): number[] {
  const out = [0, 0, 0, 0];
  for (const p of pids) {
    if (p > base && p <= base + 0x20) {
      const i = p - base - 1;
      out[i >> 3] |= 0x80 >> (i & 7);
    }
  }
  // Last bit: "the next range has something too".
  if (pids.some((p) => p > base + 0x20)) out[3] |= 0x01;
  return out;
}

/** "P0171" -> [0x01, 0x71]. */
export function encodeDtc(code: string): number[] {
  const letter = "PCBU".indexOf(code[0].toUpperCase());
  const d1 = parseInt(code[1], 16);
  const rest = parseInt(code.slice(2), 16);
  return [(letter << 6) | (d1 << 4) | (rest >> 8), rest & 0xff];
}

export interface SimOptions {
  scenario?: ScenarioId;
  /** Delay before each answer, in ms. Real BLE adapters take roughly 30 to 150 ms. */
  latencyMs?: number;
  /** Clock, for tests. */
  now?: () => number;
}

export class SimulatedElm327 implements Transport {
  readonly name = "Simulator (fake 2009 Edge)";
  readonly car: SimulatedCar;
  latencyMs: number;
  private now: () => number;
  private dataHandlers: ((s: string) => void)[] = [];
  private closeHandlers: (() => void)[] = [];
  private input = "";
  private isOpen = false;
  // Adapter settings, as after power-up.
  private echo = true;
  private spaces = true;
  private protocol = "0";
  private searched = false;
  private chain: Promise<void> = Promise.resolve();

  constructor(opts: SimOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.latencyMs = opts.latencyMs ?? 40;
    this.car = new SimulatedCar(opts.scenario ?? "healthy", this.now());
  }

  setScenario(id: ScenarioId) {
    this.car.setScenario(id, this.now());
    this.searched = false;
  }

  onData(h: (s: string) => void) {
    this.dataHandlers.push(h);
  }
  onClose(h: () => void) {
    this.closeHandlers.push(h);
  }

  async open() {
    this.isOpen = true;
  }

  async close() {
    this.isOpen = false;
    this.input = "";
  }

  /** Simulate the adapter being yanked out or going out of range. */
  simulateDisconnect() {
    this.isOpen = false;
    this.closeHandlers.forEach((h) => h());
  }

  async write(text: string) {
    if (!this.isOpen) throw new Error("Simulator is not open");
    this.input += text;
    let i: number;
    while ((i = this.input.indexOf("\r")) !== -1) {
      const cmd = this.input.slice(0, i).replace(/\n/g, "");
      this.input = this.input.slice(i + 1);
      // Answer commands strictly in order, each after the latency.
      this.chain = this.chain.then(() => this.answer(cmd));
    }
  }

  private async answer(cmd: string) {
    // Always yield to the event loop, even with zero latency, like a real link would.
    await new Promise((r) => setTimeout(r, this.latencyMs));
    if (!this.isOpen) return;
    const echo = this.echo ? cmd + "\r" : "";
    const body = this.handle(cmd.replace(/\s+/g, "").toUpperCase());
    const out = echo + body.join("\r") + "\r\r>";
    // Deliver in 20-character pieces like BLE notifications.
    for (let i = 0; i < out.length; i += 20) {
      const piece = out.slice(i, i + 20);
      this.dataHandlers.forEach((h) => h(piece));
    }
  }

  /** Returns the answer lines for one command. */
  handle(cmd: string): string[] {
    if (cmd === "") return [];
    if (cmd.startsWith("AT")) return this.handleAt(cmd.slice(2));
    if (!/^[0-9A-F]+$/.test(cmd) || cmd.length % 2 !== 0) return ["?"];
    return this.handleObd(cmd);
  }

  private handleAt(c: string): string[] {
    if (c === "Z" || c === "WS" || c === "D") {
      if (c !== "D") this.echo = true;
      this.spaces = true;
      this.protocol = "0";
      this.searched = false;
      return c === "D" ? ["OK"] : ["", "ELM327 v1.5"];
    }
    if (c === "I") return ["ELM327 v1.5"];
    if (c === "@1") return ["OBDII to RS232 Interpreter"];
    if (c === "RV") {
      this.car.update(this.now());
      return [this.car.state.voltage.toFixed(1) + "V"];
    }
    if (c === "DP") {
      const name = "ISO 15765-4 (CAN 11/500)";
      if (this.protocol === "0") return [this.searched ? `AUTO, ${name}` : "AUTO"];
      return this.protocol === "6" ? [name] : ["?"];
    }
    if (c === "DPN") return [this.protocol === "0" ? (this.searched ? "A6" : "0") : this.protocol];
    let m: RegExpExecArray | null;
    if ((m = /^E([01])$/.exec(c))) return (this.echo = m[1] === "1"), ["OK"];
    if ((m = /^S([01])$/.exec(c))) return (this.spaces = m[1] === "1"), ["OK"];
    if ((m = /^(?:SP|TP)A?([0-9A-C])$/.exec(c))) {
      this.protocol = m[1];
      this.searched = false;
      return ["OK"];
    }
    if (/^(L[01]|H[01]|AT[0-2]|ST[0-9A-F]{2}|CAF[01]|M[01]|PC|CFC[01]|AL|NL|R[01])$/.test(c)) return ["OK"];
    return ["?"];
  }

  private handleObd(cmd: string): string[] {
    if (!this.car.ecuAwake) {
      if (this.protocol === "0") return ["SEARCHING...", "UNABLE TO CONNECT"];
      return ["CAN ERROR"];
    }
    if (this.protocol !== "0" && this.protocol !== "6") return ["NO DATA"];
    const prefix: string[] = [];
    if (this.protocol === "0" && !this.searched) {
      prefix.push("SEARCHING...");
      this.searched = true;
    }
    this.car.update(this.now());
    const msgs = this.respond(cmd);
    if (msgs.length === 0) return [...prefix, "NO DATA"];
    return [...prefix, ...msgs.flatMap((m) => this.format(m))];
  }

  /** The ECU messages (data bytes only) the fake car sends back. */
  private respond(cmd: string): number[][] {
    const bytes = cmd.match(/../g)!.map((h) => parseInt(h, 16));
    const [mode, pid] = bytes;
    const car = this.car;
    const s = car.state;

    switch (mode) {
      case 0x01: {
        if (pid === undefined) return [];
        if (pid % 0x20 === 0) {
          const pcm = [0x41, pid, ...supportedBitmap(SUPPORTED_MODE1, pid)];
          if (pcm.slice(2).every((b) => b === 0)) return [];
          // The transmission computer also answers the 0100 roll call (guess, common on Fords).
          return pid === 0x00 ? [pcm, [0x41, 0x00, 0x98, 0x18, 0x00, 0x00]] : [pcm];
        }
        if (pid === 0x01) {
          const a = (car.milOn ? 0x80 : 0) | car.stored.length;
          return [[0x41, 0x01, a, 0x07, 0x65, 0x00]];
        }
        const enc = ENCODERS[pid];
        return enc ? [[0x41, pid, ...enc(s)]] : [];
      }
      case 0x02: {
        const ff = car.freezeFrame;
        if (pid === undefined) return [];
        const frame = bytes[2] ?? 0;
        if (frame !== 0) return [];
        if (pid === 0x00) return [[0x42, 0x00, 0x00, ...supportedBitmap(FREEZE_PIDS, 0)]];
        if (!ff) return [];
        if (pid === 0x02) return [[0x42, 0x02, 0x00, ...encodeDtc(ff.dtc)]];
        if (!FREEZE_PIDS.includes(pid) || !ENCODERS[pid]) return [];
        return [[0x42, pid, 0x00, ...ENCODERS[pid](ff.state)]];
      }
      case 0x03:
      case 0x07:
      case 0x0a: {
        const codes = mode === 0x03 ? car.stored : mode === 0x07 ? car.pending : [];
        const pcm = [0x40 + mode, codes.length, ...codes.flatMap(encodeDtc)];
        // The transmission computer answers too, with no codes.
        return [pcm, [0x40 + mode, 0x00]];
      }
      case 0x04:
        car.clearCodes();
        return [[0x44]];
      case 0x09: {
        if (pid === 0x00) return [[0x49, 0x00, ...supportedBitmap([0x02], 0)]];
        if (pid === 0x02) return [[0x49, 0x02, 0x01, ...[...SIM_VIN].map((ch) => ch.charCodeAt(0))]];
        return [];
      }
      default:
        return [];
    }
  }

  /** Format one ECU message as ELM327 lines (multi-frame when over 7 bytes). */
  private format(msg: number[]): string[] {
    const hex = (bs: number[]) => bs.map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join(this.spaces ? " " : "");
    if (msg.length <= 7) return [hex(msg)];
    const lines = [msg.length.toString(16).padStart(3, "0").toUpperCase()];
    lines.push(`0:${this.spaces ? " " : ""}${hex(msg.slice(0, 6))}`);
    let idx = 1;
    for (let i = 6; i < msg.length; i += 7, idx++) {
      const part = msg.slice(i, i + 7);
      while (part.length < 7) part.push(0x00);
      lines.push(`${(idx & 0xf).toString(16).toUpperCase()}:${this.spaces ? " " : ""}${hex(part)}`);
    }
    return lines;
  }
}
