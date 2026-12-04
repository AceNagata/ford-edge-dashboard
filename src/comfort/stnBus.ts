import type { Elm327 } from "../obd/elm327";
import type { Transport } from "../obd/transport";
import { dataHex, idHex, parseMonitorLine } from "./frames";
import type { CanBus, CanFrame, Network } from "./types";

/**
 * The real comfort network (Ford MS-CAN, 125 kbps, OBD pins 3 and 11) through
 * an OBDLink adapter (STN chip: MX+, EX, CX). Plain ELM327 clones are wired to
 * pins 6 and 14 only, so they can't reach MS-CAN at all.
 *
 * Commands come from the STN1100 family reference (STP, STPR, STI, STMA) and
 * the ELM327 data sheet (ATSH, ATCAF, ATR, ATH, ATS). NOT YET TESTED ON A REAL
 * ADAPTER OR CAR. Protocol 53 is "ISO 15765, 11-bit, 125 kbps" on the MS-CAN
 * pins; if the adapter reports anything else, writes stay locked.
 */

/** Adapter settings restored on close, so the rest of the app keeps working on HS-CAN. */
const RESTORE = ["ATCAF1", "ATR1", "ATH0", "ATS0", "STP33"];
export const MS_CAN_PROTOCOL = "53";

export class AdapterNotCapableError extends Error {
  constructor() {
    super("This adapter can't reach the comfort network. MS-CAN needs an OBDLink adapter (MX+, EX or CX); basic ELM327 adapters only reach the engine network.");
    this.name = "AdapterNotCapableError";
  }
}

export class StnComfortBus implements CanBus {
  readonly kind = "car" as const;
  network: Network = "unknown";
  private monitoring: Promise<unknown> | null = null;
  private onFrame: ((f: CanFrame) => void) | null = null;
  private lineBuf = "";
  private monitorEnded = false;

  constructor(
    private readonly elm: Elm327,
    private readonly transport: Transport,
  ) {
    transport.onData((chunk) => this.handleChunk(chunk));
  }

  async open() {
    this.network = "unknown";
    const id = await this.elm.send("STI").catch(() => "");
    if (!/STN/i.test(id)) throw new AdapterNotCapableError();
    for (const cmd of ["ATH1", "ATS1", "ATCAF0", "ATR0", `STP${MS_CAN_PROTOCOL}`]) await this.elm.sendChecked(cmd);
    if ((await this.confirmNetwork()) !== "ms-can") throw new Error("The adapter didn't switch to the comfort network (MS-CAN). Nothing will be sent.");
  }

  /** Ask the adapter which protocol it's really on. Anything but 53 locks writes. */
  async confirmNetwork(): Promise<Network> {
    const p = (await this.elm.send("STPR").catch(() => "")).trim();
    this.network = p === MS_CAN_PROTOCOL ? "ms-can" : p === "33" || p === "6" ? "hs-can" : "unknown";
    return this.network;
  }

  async close() {
    await this.stopMonitor();
    this.network = "unknown";
    for (const cmd of RESTORE) await this.elm.send(cmd).catch(() => "");
  }

  async startMonitor(onFrame: (f: CanFrame) => void) {
    if (this.monitoring) return;
    this.onFrame = onFrame;
    this.lineBuf = "";
    // STMA streams every frame until any character is sent; the ">" prompt
    // only comes back then, so this resolves when stopMonitor() runs.
    this.monitorEnded = false;
    this.monitoring = this.elm
      .send("STMA", 60 * 60 * 1000)
      .catch(() => "")
      .finally(() => (this.monitorEnded = true));
  }

  async stopMonitor() {
    if (!this.monitoring) return;
    const done = this.monitoring;
    this.onFrame = null;
    // Only interrupt if it's still running: a bare "\r" to an idle adapter
    // repeats the last command, which would restart monitoring.
    if (!this.monitorEnded) await this.transport.write("\r").catch(() => {});
    await Promise.race([done, new Promise((r) => setTimeout(r, 1500))]);
    this.monitoring = null;
  }

  async transmit(frame: { id: number; data: number[] }) {
    if (this.monitoring) await this.stopMonitor();
    // Check the protocol right before sending, not just at open.
    if ((await this.confirmNetwork()) !== "ms-can") throw new Error("Adapter is not on MS-CAN. Not sending.");
    await this.elm.sendChecked(`ATSH${idHex(frame.id)}`);
    // ATR0: don't wait for a reply. ATCAF0: send exactly these bytes.
    await this.elm.send(dataHex(frame.data, ""), 1000).catch(() => "");
  }

  private handleChunk(chunk: string) {
    if (!this.onFrame) return;
    this.lineBuf += chunk;
    const lines = this.lineBuf.split(/[\r\n]+/);
    this.lineBuf = lines.pop() ?? "";
    for (const line of lines) {
      const f = parseMonitorLine(line);
      if (f) this.onFrame(f);
    }
  }
}
