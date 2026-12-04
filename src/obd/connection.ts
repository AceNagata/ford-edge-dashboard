import { Elm327, ElmError, type ElmLogEntry } from "./elm327";
import { detectElmError, messagesForRequest, parseObdResponse, type ElmErrorCode } from "./parse";
import { decodeMonitorStatus, decodeSupportedBitmap } from "./pids";
import type { Transport } from "./transport";

export type ConnectionState = "disconnected" | "connecting" | "connected" | "error";

export interface ConnectionInfo {
  adapterName: string;
  /** ELM327 version string, e.g. "ELM327 v1.5" (clones often claim v1.5 or v2.1). */
  elmVersion: string | null;
  /** Protocol the adapter settled on, e.g. "ISO 15765-4 (CAN 11/500)". */
  protocol: string | null;
  /** True once the car's computer has answered at least one request. */
  carResponding: boolean;
}

export interface ConnectionSnapshot {
  state: ConnectionState;
  info: ConnectionInfo | null;
  /** Plain-English explanation of the last problem, if any. */
  message: string | null;
}

/** Plain-English explanations for adapter errors. */
export const FRIENDLY_ERRORS: Record<ElmErrorCode, string> = {
  NO_DATA: "The car didn't answer that request. It may not support it, or the key may be off.",
  UNABLE_TO_CONNECT: "The adapter is on, but the car isn't answering. Turn the key to ON (or start the engine) and try again.",
  CAN_ERROR: "The adapter can't talk on the car's network. Check it's pushed fully into the port under the dash and the key is ON.",
  BUS_ERROR: "The adapter saw an error on the car's network. Unplug it, plug it back in, and try again.",
  BUS_BUSY: "The car's network is too busy right now. Try again in a moment.",
  DATA_ERROR: "The answer from the car was garbled. Try again.",
  BUFFER_FULL: "The adapter's memory filled up. Try again; if it keeps happening the adapter may be too slow.",
  STOPPED: "The request was interrupted. Try again.",
  ADAPTER_ERROR: "The adapter reported an internal error or reset. Unplug it and plug it back in.",
  UNKNOWN_COMMAND: "The adapter didn't understand that command.",
  TIMEOUT: "The adapter stopped answering. It may have gone out of range or lost power.",
};

/** Settings that the rest of the app (and other modules) can rely on after connect. */
export const INIT_COMMANDS: { cmd: string; optional: boolean }[] = [
  { cmd: "ATE0", optional: false }, // echo off
  { cmd: "ATL0", optional: true }, // no linefeeds
  { cmd: "ATS0", optional: true }, // no spaces between bytes (faster over BLE)
  { cmd: "ATH0", optional: false }, // no CAN headers
  { cmd: "ATAT1", optional: true }, // adaptive timing
  // 2008+ Fords use ISO 15765-4 CAN, 11-bit, 500 kbaud = protocol 6.
  // If the car doesn't answer on 6 we fall back to automatic search.
  { cmd: "ATSP6", optional: false },
];

/**
 * The connection to the car through an ELM327 adapter.
 *
 * Other parts of the app use:
 *  - sendCommand(cmd) for the raw cleaned text answer
 *  - query(cmd) for parsed byte arrays (one per ECU message)
 *  - helpers like getSupportedPids(), readVin(), readMonitorStatus()
 */
export class ObdConnection {
  readonly elm: Elm327;
  private snapshot: ConnectionSnapshot = { state: "disconnected", info: null, message: null };
  private listeners = new Set<(s: ConnectionSnapshot) => void>();
  private supportedPids: string[] | null = null;
  private closing = false;

  constructor(readonly transport: Transport) {
    this.elm = new Elm327(transport);
    transport.onClose(() => {
      if (this.closing) return;
      this.supportedPids = null;
      this.set({ state: "error", message: "Lost the connection to the adapter. Check it's still plugged in and in range, then reconnect." });
    });
  }

  get state(): ConnectionSnapshot {
    return this.snapshot;
  }

  subscribe(listener: (s: ConnectionSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  onLog(listener: (e: ElmLogEntry) => void): () => void {
    return this.elm.onLog(listener);
  }

  private set(patch: Partial<ConnectionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((l) => l(this.snapshot));
  }

  async connect(): Promise<void> {
    this.closing = false;
    this.set({ state: "connecting", message: "Connecting to the adapter…", info: null });
    try {
      await this.transport.open();
      this.set({ message: "Resetting the adapter…" });
      const reset = await this.elm.send("ATZ", 6000).catch(() => "");
      const elmVersion = /ELM327\s*v?[\d.]+/i.exec(reset)?.[0] ?? null;
      for (const { cmd, optional } of INIT_COMMANDS) {
        try {
          await this.elm.sendChecked(cmd);
        } catch (err) {
          if (!optional) throw err;
          this.elm.log("info", `${cmd} not supported by this adapter, continuing`);
        }
      }
      const info: ConnectionInfo = { adapterName: this.transport.name, elmVersion, protocol: null, carResponding: false };
      this.set({ info, message: "Talking to the car…" });
      await this.probeCar();
    } catch (err) {
      await this.transport.close().catch(() => {});
      this.set({ state: "error", message: describeError(err) });
      throw err;
    }
  }

  /**
   * Check whether the car's computer answers. Called on connect, and again by
   * the UI's "Try again" button after the user turns the key on.
   */
  async probeCar(): Promise<boolean> {
    let text = await this.elm.send("0100", 8000);
    if (detectElmError(text)) {
      this.elm.log("info", "No answer on CAN 11/500, letting the adapter search for the protocol");
      await this.elm.send("ATSP0");
      text = await this.elm.send("0100", 15000);
    }
    const err = detectElmError(text);
    const protocol = await this.elm.send("ATDP").catch(() => null);
    const carResponding = !err;
    this.set({
      state: "connected",
      info: { ...(this.snapshot.info ?? { adapterName: this.transport.name, elmVersion: null }), protocol: protocol?.replace(/^AUTO,\s*/i, "") ?? null, carResponding },
      message: carResponding ? null : FRIENDLY_ERRORS[err ?? "UNABLE_TO_CONNECT"],
    });
    return carResponding;
  }

  async disconnect(): Promise<void> {
    this.closing = true;
    this.elm.failAll(new Error("Disconnected"));
    this.supportedPids = null;
    await this.transport.close().catch(() => {});
    this.set({ state: "disconnected", info: null, message: null });
  }

  /**
   * Send any command (AT or OBD) and get the cleaned text back, e.g.
   * sendCommand("03") -> "43020171017400". Adapter errors come back as text
   * ("NO DATA"); they don't throw. Only timeouts and lost connections throw.
   */
  sendCommand = (cmd: string, timeoutMs?: number): Promise<string> => {
    // Arrow function so it can be passed around unbound: <Screen sendCommand={conn.sendCommand} />
    return this.elm.send(cmd, timeoutMs);
  };

  /**
   * Send an OBD request and return the matching answers as byte arrays, one per
   * ECU that answered. "NO DATA" gives []. Other adapter errors throw ElmError.
   */
  async query(cmd: string, timeoutMs?: number): Promise<number[][]> {
    const text = await this.elm.send(cmd, timeoutMs);
    const err = detectElmError(text);
    if (err === "NO_DATA") return [];
    if (err) throw new ElmError(err, cmd, text);
    return messagesForRequest(parseObdResponse(text), cmd);
  }

  /** Mode 01 PIDs the car says it supports, e.g. ["0101", "0104", "0105", ...]. Cached. */
  async getSupportedPids(): Promise<string[]> {
    if (this.supportedPids) return this.supportedPids;
    const all = new Set<string>();
    for (let base = 0x00; base <= 0xa0; base += 0x20) {
      const req = "01" + base.toString(16).padStart(2, "0").toUpperCase();
      const msgs = await this.query(req).catch(() => []);
      if (msgs.length === 0) break;
      for (const m of msgs) decodeSupportedBitmap(m).forEach((p) => all.add(p));
      const next = "01" + (base + 0x20).toString(16).padStart(2, "0").toUpperCase();
      if (!all.has(next)) break;
    }
    this.supportedPids = [...all].sort();
    return this.supportedPids;
  }

  /** Vehicle Identification Number via mode 09 PID 02, or null if not available. */
  async readVin(): Promise<string | null> {
    const msgs = await this.query("0902", 6000).catch(() => []);
    for (const m of msgs) {
      // CAN: 49 02 01 <17 ASCII bytes>
      const ascii = String.fromCharCode(...m.slice(3).filter((b) => b >= 0x20 && b < 0x7f));
      if (ascii.length >= 17) return ascii.slice(-17);
    }
    return null;
  }

  /** Check engine light state and stored code count (from PID 0101). */
  async readMonitorStatus(): Promise<{ milOn: boolean; storedCodes: number } | null> {
    const msgs = await this.query("0101").catch(() => []);
    // Several ECUs may answer; the light is on if any of them says so.
    const all = msgs.map(decodeMonitorStatus).filter((x): x is NonNullable<typeof x> => !!x);
    if (all.length === 0) return null;
    return { milOn: all.some((s) => s.milOn), storedCodes: all.reduce((n, s) => n + s.storedCodes, 0) };
  }

  /** Battery voltage measured by the adapter at the OBD port (ATRV), in volts. */
  async readBatteryVoltage(): Promise<number | null> {
    const text = await this.elm.send("ATRV").catch(() => "");
    const m = /([\d.]+)\s*V/i.exec(text);
    return m ? parseFloat(m[1]) : null;
  }
}

export function describeError(err: unknown): string {
  if (err instanceof ElmError) return FRIENDLY_ERRORS[err.code];
  if (err instanceof Error) {
    if (err.name === "NotFoundError") return "No adapter was picked. Make sure it's plugged in (its light should be on) and try again.";
    if (err.name === "SecurityError") return "The browser blocked Bluetooth. Open the app over https (or localhost) in Chrome.";
    if (err.name === "NetworkError") return "Couldn't connect to the adapter over Bluetooth. Move closer, unplug and replug it, and try again.";
    return err.message;
  }
  return String(err);
}
