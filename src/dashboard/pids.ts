/**
 * Display metadata for the OBD-II Mode 01 PIDs shown on the live dashboard:
 * labels, gauge ranges, plain-English help. Decoding raw bytes lives in
 * src/obd/pids.ts (connection layer); values arrive here already in metric units.
 * Which PIDs the 2009 Edge actually answers is NOT guaranteed; the app should
 * ask the car with PIDs 0100/0120/0140 ("which PIDs do you support?") and hide
 * the rest. Anything marked `guess: true` is a Ford-Edge-specific assumption
 * that still needs confirming on the real car.
 */

export type UnitSystem = 'us' | 'metric';

export interface PidDef {
  /** Mode + PID as hex, e.g. "010C". */
  pid: string;
  /** Short label for the gauge or legend. */
  label: string;
  /** Metric unit the connection layer emits for this PID. */
  unit: string;
  /** Display range in metric units (gauge sweep / chart axis). */
  min: number;
  max: number;
  /** Plain-English explanation shown under the gauge. */
  help: string;
  /** True when something about this PID on this car is an assumption. */
  guess?: boolean;
  guessNote?: string;
}

export const PIDS: Record<string, PidDef> = {
  '010C': {
    pid: '010C', label: 'Engine RPM', unit: 'rpm', min: 0, max: 7000,
    help: 'How fast the engine is spinning. Warm idle on the 3.5L V6 is usually around 600 to 750 rpm.',
    guess: true, guessNote: 'Idle range is from typical 3.5L Duratec reports, not a Ford spec.',
  },
  '010D': {
    pid: '010D', label: 'Speed', unit: 'km/h', min: 0, max: 200,
    help: 'Vehicle speed as the engine computer sees it. Should match the speedometer.',
  },
  '0105': {
    pid: '0105', label: 'Coolant temp', unit: '°C', min: -40, max: 130,
    help: 'Engine coolant temperature. Once warm it should sit steady, roughly 90 to 105 °C (195 to 220 °F). Slow to warm up often means a stuck-open thermostat.',
    guess: true, guessNote: 'Normal band is a typical value; exact thermostat rating for this engine not confirmed.',
  },
  '0104': {
    pid: '0104', label: 'Engine load', unit: '%', min: 0, max: 100,
    help: 'How hard the engine is working compared with its maximum. Warm idle is typically 15 to 35%.',
  },
  '0111': {
    pid: '0111', label: 'Throttle', unit: '%', min: 0, max: 100,
    help: 'Throttle plate position. It never reads a true 0% at idle; a resting value in the teens is normal for an electronic throttle.',
  },
  '0142': {
    pid: '0142', label: 'Battery / charging', unit: 'V', min: 10, max: 16,
    help: 'Voltage at the engine computer. Engine running: about 13.5 to 14.8 V means the alternator is charging. Below 13 V running suggests a charging problem.',
  },
  '010F': {
    pid: '010F', label: 'Intake air temp', unit: '°C', min: -40, max: 100,
    help: 'Temperature of air entering the engine. Should be close to outside temperature when cold, a bit higher once warm.',
  },
  '0110': {
    pid: '0110', label: 'Mass air flow', unit: 'g/s', min: 0, max: 200,
    help: 'How much air the engine is breathing. A rough rule: warm idle on a 3.5L is around 3 to 5 g/s. Too low for the RPM can mean a dirty MAF sensor.',
    guess: true, guessNote: 'Idle MAF figure is a rule of thumb (about 1 g/s per litre).',
  },
  '010E': {
    pid: '010E', label: 'Timing advance', unit: '°', min: -20, max: 50,
    help: 'Spark timing before top dead centre. Drops briefly when the computer hears knock.',
  },
  '012F': {
    pid: '012F', label: 'Fuel level', unit: '%', min: 0, max: 100,
    help: 'Fuel tank level as reported to the engine computer.',
    guess: true, guessNote: 'Not every 2009 Ford reports this over OBD-II; may be unsupported.',
  },
  // ---- Fuel trims: how much the computer is adding (+) or removing (-) fuel.
  '0106': {
    pid: '0106', label: 'Short trim B1', unit: '%', min: -25, max: 25,
    help: 'Moment-to-moment fuel correction, bank 1. Bounces around 0; that is normal.',
  },
  '0107': {
    pid: '0107', label: 'Long trim B1', unit: '%', min: -25, max: 25,
    help: 'Learned fuel correction, bank 1. Within ±10% is healthy.',
  },
  '0108': {
    pid: '0108', label: 'Short trim B2', unit: '%', min: -25, max: 25,
    help: 'Moment-to-moment fuel correction, bank 2.',
  },
  '0109': {
    pid: '0109', label: 'Long trim B2', unit: '%', min: -25, max: 25,
    help: 'Learned fuel correction, bank 2. Within ±10% is healthy.',
  },
  // ---- Narrowband O2 sensors (voltage). Byte A / 200 = volts.
  '0114': {
    pid: '0114', label: 'O2 B1S1 (upstream)', unit: 'V', min: 0, max: 1,
    help: 'Upstream O2 sensor, bank 1. A healthy one switches quickly between about 0.1 V (lean) and 0.9 V (rich).',
    guess: true, guessNote: 'Assumes narrowband upstream sensors. If the car answers 0124/0134 instead, it uses wideband sensors.',
  },
  '0115': {
    pid: '0115', label: 'O2 B1S2 (downstream)', unit: 'V', min: 0, max: 1,
    help: 'Downstream O2 sensor after the catalytic converter, bank 1. Should stay fairly steady (around 0.6 to 0.8 V). If it switches like the upstream one, the converter may be worn.',
  },
  '0118': {
    pid: '0118', label: 'O2 B2S1 (upstream)', unit: 'V', min: 0, max: 1,
    help: 'Upstream O2 sensor, bank 2.',
    guess: true, guessNote: 'PID 0118 assumes the "2 banks × 4 sensors" layout (PID 0113). Confirm with 0113 on the car.',
  },
  '0119': {
    pid: '0119', label: 'O2 B2S2 (downstream)', unit: 'V', min: 0, max: 1,
    help: 'Downstream O2 sensor, bank 2. Should stay fairly steady.',
    guess: true, guessNote: 'Same layout assumption as 0118.',
  },
};

/** PIDs polled by the dashboard, in rough priority order (fast-changing first). */
export const DASHBOARD_PIDS = [
  '010C', '010D', '0104', '0111', '0106', '0108', '0114', '0118', '0115', '0119',
  '0107', '0109', '0110', '010E', '0105', '010F', '0142', '012F',
];

// ---------- unit conversion for display ----------

export interface Display { value: number; unit: string; min: number; max: number }

export function toDisplay(def: PidDef, metric: number, units: UnitSystem): Display {
  if (units === 'us') {
    if (def.unit === 'km/h') return { value: metric * 0.621371, unit: 'mph', min: def.min * 0.621371, max: def.max * 0.621371 };
    if (def.unit === '°C') return { value: c2f(metric), unit: '°F', min: c2f(def.min), max: c2f(def.max) };
  }
  return { value: metric, unit: def.unit, min: def.min, max: def.max };
}

const c2f = (c: number) => (c * 9) / 5 + 32;

/** Decimal places that make sense for a unit. */
export function decimals(unit: string): number {
  if (unit === 'V') return 2;
  if (unit === '%' || unit === 'g/s' || unit === '°') return 1;
  return 0;
}
