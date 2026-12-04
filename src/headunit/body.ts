/**
 * Body status: doors, turn signals, tire pressure.
 *
 * None of these are in standard OBD-II. On a 2009 Edge they live in the body
 * control module / smart junction box, mostly on Ford's MS-CAN bus, and would
 * need Ford-specific requests and an adapter that can switch to MS-CAN. Until
 * that is worked out on the real car, only the simulator fills this in.
 */

export type Corner = "fl" | "fr" | "rl" | "rr";
export type Door = Corner | "hatch";

export interface BodyState {
  doors: Record<Door, boolean>;
  blinker: { left: boolean; right: boolean };
  /** Tire pressure in psi, or null when unknown. */
  tirePsi: Record<Corner, number | null>;
}

/** Recommended cold pressure from the door placard. 35 psi is a guess for the 2009 Edge; check the driver door jamb. */
export const PLACARD_PSI = 35;
/** TPMS lights up about 25% under the placard (US rule); 26 psi here. */
export const LOW_PSI = Math.round(PLACARD_PSI * 0.75);

export function isLow(psi: number | null): boolean {
  return psi != null && psi < LOW_PSI;
}

export function lowTires(b: BodyState): Corner[] {
  return (Object.keys(b.tirePsi) as Corner[]).filter((c) => isLow(b.tirePsi[c]));
}

export function openDoors(b: BodyState): Door[] {
  return (Object.keys(b.doors) as Door[]).filter((d) => b.doors[d]);
}

export const DOOR_NAMES: Record<Door, string> = {
  fl: "Driver door",
  fr: "Passenger door",
  rl: "Rear left door",
  rr: "Rear right door",
  hatch: "Liftgate",
};

export const TIRE_NAMES: Record<Corner, string> = {
  fl: "Front left",
  fr: "Front right",
  rl: "Rear left",
  rr: "Rear right",
};

/**
 * Made-up body events that line up with the simulator's 90 s drive loop
 * (idle, city, highway, slow down, idle): the driver door opens while parked,
 * the left signal comes on pulling away, the right one while slowing to turn.
 * The rear left tire is a bit low so the warning can be seen.
 */
export function simulateBody(elapsedSec: number, lowTireScenario = true): BodyState {
  const t = ((elapsedSec % 90) + 90) % 90;
  const flash = Math.floor(elapsedSec / 0.4) % 2 === 0; // ~75 flashes a minute
  return {
    doors: { fl: t >= 2 && t < 7, fr: false, rl: false, rr: false, hatch: t >= 84 && t < 89 },
    blinker: { left: t >= 9 && t < 14 && flash, right: t >= 72 && t < 81 && flash },
    tirePsi: { fl: 35, fr: 34, rl: lowTireScenario ? 24 : 35, rr: 35 },
  };
}

export const UNKNOWN_BODY: BodyState = {
  doors: { fl: false, fr: false, rl: false, rr: false, hatch: false },
  blinker: { left: false, right: false },
  tirePsi: { fl: null, fr: null, rl: null, rr: null },
};
