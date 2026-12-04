import type { Units } from "../settings/settings";
import type { LearnedAction } from "../comfort/types";

/**
 * The always-on climate strip. It mirrors the 2009 Edge's DATC panel (Owner
 * Guide p.51-53, p.129): separate driver and passenger temperatures with a
 * DUAL button, AUTO, A/C, recirculate, fan up/down, and a heated seat button
 * per side that cycles high → low → off.
 *
 * The car doesn't report the panel's settings yet, so this is the screen's own
 * idea of them. Nothing here talks to the car.
 */

/** 0 = off, 1 = high, 2 = low: the order the car's seat buttons cycle in. */
export type SeatHeat = 0 | 1 | 2;

export interface ClimateState {
  /** Set temperatures, °C. */
  driverC: number;
  passengerC: number;
  /** Passenger side has its own temperature. Off = it follows the driver. */
  dual: boolean;
  auto: boolean;
  ac: boolean;
  recirc: boolean;
  /** Manual fan speed, 1 to 7. Only used while `auto` is off. */
  fan: number;
  driverSeat: SeatHeat;
  passengerSeat: SeatHeat;
}

export type ClimateSlot =
  | "driver-warmer"
  | "driver-cooler"
  | "passenger-warmer"
  | "passenger-cooler"
  | "auto"
  | "dual"
  | "ac"
  | "recirc"
  | "fan-up"
  | "fan-down"
  | "driver-seat"
  | "passenger-seat";

/**
 * Name to give each button in learn mode (Climate screen) so the strip finds it.
 * Matching ignores letter case.
 */
export const SLOT_LABELS: Record<ClimateSlot, string> = {
  "driver-warmer": "Driver warmer",
  "driver-cooler": "Driver cooler",
  "passenger-warmer": "Passenger warmer",
  "passenger-cooler": "Passenger cooler",
  auto: "AUTO",
  dual: "DUAL",
  ac: "A/C",
  recirc: "Recirculate",
  "fan-up": "Fan up",
  "fan-down": "Fan down",
  "driver-seat": "Driver heated seat",
  "passenger-seat": "Passenger heated seat",
};

export const DEFAULT_CLIMATE: ClimateState = {
  driverC: 21.5,
  passengerC: 21.5,
  dual: false,
  auto: true,
  ac: true,
  recirc: false,
  fan: 3,
  driverSeat: 0,
  passengerSeat: 0,
};

/** 60 °F to 85 °F, the usual DATC range (guess for this car). */
export const MIN_C = (60 - 32) * (5 / 9);
export const MAX_C = (85 - 32) * (5 / 9);
export const FAN_MAX = 7;

const clampC = (c: number) => Math.min(MAX_C, Math.max(MIN_C, c));
/** One press: 1 °F in US units, 0.5 °C in metric, like the panel's display steps. */
const step = (units: Units) => (units === "us" ? 5 / 9 : 0.5);
const nextSeat = (s: SeatHeat): SeatHeat => ((s + 1) % 3) as SeatHeat;

export function passengerTemp(s: ClimateState): number {
  return s.dual ? s.passengerC : s.driverC;
}

/** What one press of a strip button does. */
export function press(s: ClimateState, slot: ClimateSlot, units: Units): ClimateState {
  const d = step(units);
  switch (slot) {
    case "driver-warmer":
      return { ...s, driverC: clampC(s.driverC + d), passengerC: s.dual ? s.passengerC : clampC(s.driverC + d) };
    case "driver-cooler":
      return { ...s, driverC: clampC(s.driverC - d), passengerC: s.dual ? s.passengerC : clampC(s.driverC - d) };
    // Changing the passenger side turns DUAL on (guess: how most Ford DATC panels behave).
    case "passenger-warmer":
      return { ...s, dual: true, passengerC: clampC(passengerTemp(s) + d) };
    case "passenger-cooler":
      return { ...s, dual: true, passengerC: clampC(passengerTemp(s) - d) };
    case "dual":
      return s.dual ? { ...s, dual: false, passengerC: s.driverC } : { ...s, dual: true, passengerC: s.driverC };
    case "auto":
      return { ...s, auto: true };
    case "ac":
      return { ...s, ac: !s.ac };
    case "recirc":
      return { ...s, recirc: !s.recirc };
    case "fan-up":
      return { ...s, auto: false, fan: Math.min(FAN_MAX, s.auto ? s.fan : s.fan + 1) };
    case "fan-down":
      return { ...s, auto: false, fan: Math.max(1, s.auto ? s.fan : s.fan - 1) };
    case "driver-seat":
      return { ...s, driverSeat: nextSeat(s.driverSeat) };
    case "passenger-seat":
      return { ...s, passengerSeat: nextSeat(s.passengerSeat) };
  }
}

/** Set temperature as the panel shows it: whole °F, or °C to the half degree. */
export function showTemp(c: number, units: Units): string {
  if (units === "us") return `${Math.round((c * 9) / 5 + 32)}°`;
  return `${(Math.round(c * 2) / 2).toFixed(1)}°`;
}

export const SEAT_WORDS: Record<SeatHeat, string> = { 0: "Off", 1: "High", 2: "Low" };

/** The learned car button for a strip slot, if the user taught one with that name. */
export function linkedAction(actions: LearnedAction[], slot: ClimateSlot, source: "car" | "simulator"): LearnedAction | undefined {
  const want = SLOT_LABELS[slot].toLowerCase();
  return actions.find((a) => a.source === source && a.label.trim().toLowerCase() === want);
}

const KEY = "climate.strip.v1";

export function sanitizeClimate(raw: unknown): ClimateState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  return {
    driverC: clampC(num(r.driverC, DEFAULT_CLIMATE.driverC)),
    passengerC: clampC(num(r.passengerC, DEFAULT_CLIMATE.passengerC)),
    dual: bool(r.dual, DEFAULT_CLIMATE.dual),
    auto: bool(r.auto, DEFAULT_CLIMATE.auto),
    ac: bool(r.ac, DEFAULT_CLIMATE.ac),
    recirc: bool(r.recirc, DEFAULT_CLIMATE.recirc),
    fan: Math.min(FAN_MAX, Math.max(1, Math.round(num(r.fan, DEFAULT_CLIMATE.fan)))),
    // Seat heaters switch off with the ignition, so never restore them as on.
    driverSeat: 0 as SeatHeat,
    passengerSeat: 0 as SeatHeat,
  };
}

export function loadClimate(): ClimateState {
  try {
    return sanitizeClimate(JSON.parse(localStorage.getItem(KEY) ?? "{}"));
  } catch {
    return DEFAULT_CLIMATE;
  }
}

export function saveClimate(s: ClimateState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked */
  }
}
