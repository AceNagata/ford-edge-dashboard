import { idHex } from "./frames";
import { COMFORT_CATEGORIES, type CanBus, type LearnedAction } from "./types";

/**
 * Safety rules for anything the app sends to the car. Every write goes through
 * `checkAction`; there is no other path to `CanBus.transmit` in the app.
 *
 * What this protects against:
 *  - Sending on the high-speed network (engine, transmission, ABS, steering,
 *    airbags live there). Writes need the adapter to confirm it's on MS-CAN.
 *  - Diagnostic and programming traffic. Ids 0x700 to 0x7FF are module
 *    request/response addresses (including 0x7DF broadcast and 0x7E0 PCM), so
 *    the app can never ask a module to run a test, clear memory or reflash.
 *  - Made-up frames. The app only sends frames it saw on MS-CAN while the user
 *    pressed a real button, and only for comfort categories.
 *  - Flooding. A few frames per second at most, and only while armed.
 */

/** Ids reserved for diagnostics and module programming. Never sent. */
export const BLOCKED_ID_RANGES: [number, number][] = [[0x700, 0x7ff]];

/** Arming lasts this long, then switches itself off. */
export const ARM_TIMEOUT_MS = 2 * 60 * 1000;
/** No more than this many frames in any one second. */
export const MAX_FRAMES_PER_SECOND = 6;
/** One button press may send at most this many frames (press, hold, release). */
export const MAX_FRAMES_PER_ACTION = 4;

export interface GuardState {
  armed: boolean;
  armedAt: number | null;
  /** Times of recent frames sent, for the rate limit. */
  recentSends: number[];
}

export type GuardResult = { ok: true } | { ok: false; reason: string };

export function isBlockedId(id: number): boolean {
  return id < 0 || id > 0x7ff || BLOCKED_ID_RANGES.some(([lo, hi]) => id >= lo && id <= hi);
}

export function armExpired(g: GuardState, now: number): boolean {
  return g.armed && g.armedAt != null && now - g.armedAt > ARM_TIMEOUT_MS;
}

/** Can this learned action be sent on this bus right now? */
export function checkAction(action: LearnedAction, bus: Pick<CanBus, "kind" | "network">, g: GuardState, now: number): GuardResult {
  if (!g.armed || armExpired(g, now)) return { ok: false, reason: "Controls are locked. Turn on “Arm screen controls” first." };
  if (bus.network !== "ms-can") return { ok: false, reason: "The adapter isn't confirmed on the comfort network (MS-CAN), so nothing was sent." };
  if (!(action.category in COMFORT_CATEGORIES)) return { ok: false, reason: `“${action.label}” isn't a comfort function, so it can't be sent.` };
  if (bus.kind === "car" && action.source !== "car") return { ok: false, reason: "This button was learned in the simulator. Teach it again in the car before using it there." };
  if (bus.kind === "simulator" && action.source !== "simulator") return { ok: false, reason: "This button was learned in the car. Switch to the car to use it." };
  if (action.frames.length === 0) return { ok: false, reason: "This button has nothing to send." };
  if (action.frames.length > MAX_FRAMES_PER_ACTION) return { ok: false, reason: `This button sends ${action.frames.length} frames; the limit is ${MAX_FRAMES_PER_ACTION}.` };
  for (const f of action.frames) {
    if (isBlockedId(f.id)) return { ok: false, reason: `Frame ${idHex(f.id)} is a diagnostic/programming address. Blocked.` };
    if (f.data.length > 8 || f.data.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) return { ok: false, reason: `Frame ${idHex(f.id)} has invalid data.` };
  }
  const lastSecond = g.recentSends.filter((t) => now - t < 1000).length;
  if (lastSecond + action.frames.length > MAX_FRAMES_PER_SECOND) return { ok: false, reason: "Too many presses at once. Wait a second and try again." };
  return { ok: true };
}

/**
 * The only thing in the app that calls `transmit`. Holds the arm switch and the
 * rate limit, and re-checks the rules before each frame.
 */
export class ComfortWriter {
  private g: GuardState = { armed: false, armedAt: null, recentSends: [] };
  private listeners = new Set<() => void>();

  constructor(
    private readonly bus: CanBus,
    private readonly now: () => number = Date.now,
  ) {}

  get state(): Readonly<GuardState> {
    if (armExpired(this.g, this.now())) this.disarm();
    return this.g;
  }

  subscribe(l: () => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private emit() {
    this.listeners.forEach((l) => l());
  }

  arm() {
    this.g = { ...this.g, armed: true, armedAt: this.now() };
    this.emit();
  }

  disarm() {
    if (!this.g.armed) return;
    this.g = { ...this.g, armed: false, armedAt: null };
    this.emit();
  }

  /** Send a learned button. Resolves with the guard's answer; never throws for a refusal. */
  async press(action: LearnedAction): Promise<GuardResult> {
    const now = this.now();
    if (armExpired(this.g, now)) this.disarm();
    const verdict = checkAction(action, this.bus, this.g, now);
    if (!verdict.ok) return verdict;
    for (const f of action.frames) {
      // Re-check per frame: the bus could drop off MS-CAN or be disarmed mid-way.
      if (!this.g.armed || this.bus.network !== "ms-can" || isBlockedId(f.id)) return { ok: false, reason: "Stopped part way: controls were locked or the adapter left MS-CAN." };
      await this.bus.transmit({ id: f.id, data: [...f.data] });
      this.g = { ...this.g, recentSends: [...this.g.recentSends.filter((t) => this.now() - t < 1000), this.now()] };
    }
    // Any press restarts the 2 minute arm window.
    this.g = { ...this.g, armedAt: this.now() };
    this.emit();
    return { ok: true };
  }
}
