import type { ObdConnection } from "./connection";
import { DEFAULT_LIVE_PIDS, PID_BY_ID, decodePid } from "./pids";

/** One decoded reading. Units are metric, as reported by the car. */
export interface LiveSample {
  /** Mode + PID, e.g. "010C". */
  pid: string;
  value: number;
  unit: string;
  /** Time the answer arrived, ms since epoch. */
  t: number;
}

export type LiveListener = (sample: LiveSample) => void;

/**
 * Polls the selected PIDs round-robin as fast as the adapter allows and emits
 * decoded samples. A cheap BLE ELM327 manages roughly 5 to 15 requests per
 * second (a guess from typical clones), so the more PIDs you select the slower
 * each one refreshes.
 *
 * PIDs the car doesn't support are skipped automatically.
 */
export class LiveDataSource {
  private pids: string[] = [...DEFAULT_LIVE_PIDS];
  private listeners = new Set<LiveListener>();
  private running = false;
  private loop: Promise<void> | null = null;
  private latest = new Map<string, LiveSample>();
  /** Bumped on every start(), so an older loop that is still finishing exits. */
  private generation = 0;
  /** Extra pause between full rounds, to leave room for other requests. */
  roundDelayMs = 0;

  constructor(private readonly connection: ObdConnection) {}

  /** Connect the underlying connection if needed and start polling. */
  async connect(): Promise<void> {
    if (this.connection.state.state !== "connected") await this.connection.connect();
    this.start();
  }

  async disconnect(): Promise<void> {
    await this.stop();
    await this.connection.disconnect();
  }

  setPids(pids: string[]) {
    this.pids = pids.map((p) => p.toUpperCase()).filter((p) => PID_BY_ID[p]);
  }

  getPids(): string[] {
    return [...this.pids];
  }

  getSupportedPids(): Promise<string[]> {
    return this.connection.getSupportedPids();
  }

  /** Most recent sample for each PID seen so far. */
  getLatest(): Map<string, LiveSample> {
    return new Map(this.latest);
  }

  subscribe(listener: LiveListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get isRunning() {
    return this.running;
  }

  start() {
    if (this.running) return;
    // Polling stops itself after repeated failures; let a later start() retry.
    this.running = true;
    const gen = ++this.generation;
    this.loop = this.run(gen);
  }

  async stop() {
    this.running = false;
    await this.loop?.catch(() => {});
    this.loop = null;
  }

  private async run(gen: number) {
    const live = () => this.running && this.generation === gen;
    let supported: Set<string> | null = null;
    try {
      const list = await this.connection.getSupportedPids();
      supported = list.length > 0 ? new Set(list) : null;
    } catch {
      supported = null; // poll everything and let NO DATA sort it out
    }
    let failures = 0;
    while (live()) {
      const pids = this.pids.filter((p) => !supported || supported.has(p));
      if (pids.length === 0) {
        await sleep(250);
        continue;
      }
      for (const pid of pids) {
        if (!live()) return;
        const def = PID_BY_ID[pid];
        try {
          const msgs = await this.connection.query(pid, 2000);
          failures = 0;
          for (const m of msgs) {
            const value = decodePid(def, m);
            if (value === null) continue;
            const sample = { pid, value, unit: def.unit, t: Date.now() };
            this.latest.set(pid, sample);
            this.listeners.forEach((l) => l(sample));
            break; // first ECU that answers wins (the engine computer on the Edge)
          }
        } catch {
          failures++;
          if (this.connection.state.state !== "connected" || failures > 10) {
            if (this.generation === gen) this.running = false;
            return;
          }
          await sleep(200);
        }
      }
      if (this.roundDelayMs > 0) await sleep(this.roundDelayMs);
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
