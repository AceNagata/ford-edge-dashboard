/** One frame on a CAN bus. Only 11-bit ids are supported. */
export interface CanFrame {
  /** 11-bit arbitration id, 0x000 to 0x7FF. */
  id: number;
  /** 0 to 8 data bytes. */
  data: number[];
  /** When it was seen (ms since epoch). Not used when sending. */
  t: number;
}

/** Which network a bus is really on. Writes need "ms-can". */
export type Network = "ms-can" | "hs-can" | "unknown";

/**
 * Comfort functions the app may ever send. Anything not on this list can't be
 * learned or sent. There is deliberately no category for engine, transmission,
 * brakes, steering, airbags, lights outside the car, locks or anything else.
 */
export const COMFORT_CATEGORIES = {
  climate: "Climate",
  seats: "Heated seats",
  "interior-lights": "Interior lights",
  audio: "Audio",
} as const;
export type ComfortCategory = keyof typeof COMFORT_CATEGORIES;

/** A screen button the user taught the app by pressing the real one. */
export interface LearnedAction {
  id: string;
  category: ComfortCategory;
  /** What the user called it, e.g. "Fan up". */
  label: string;
  /** Frames to send, in order. Every one was seen on MS-CAN during learning. */
  frames: { id: number; data: number[] }[];
  /** Where it was learned: the simulator's fake network, or the real car. */
  source: "simulator" | "car";
  /** The user tried it and said the car (or simulator) reacted. */
  confirmed: boolean;
  learnedAt: number;
}

/** A comfort network the app can listen to and, with guardrails, send on. */
export interface CanBus {
  readonly kind: "simulator" | "car";
  /** Which network the adapter says it's on. Checked again before every write. */
  readonly network: Network;
  open(): Promise<void>;
  close(): Promise<void>;
  /** Start passing every frame on the bus to `onFrame`. */
  startMonitor(onFrame: (f: CanFrame) => void): Promise<void>;
  stopMonitor(): Promise<void>;
  /** Put one frame on the bus. Callers go through `ComfortWriter`, never this directly. */
  transmit(frame: { id: number; data: number[] }): Promise<void>;
}
