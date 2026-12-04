/**
 * Standard OBD-II mode 01 PIDs (SAE J1979) that are useful on a 2009 Ford Edge
 * (3.5L V6, two banks). Values are decoded to metric, which is what the car
 * reports; use `toDisplayUnits` for mph / °F / psi.
 *
 * Which of these the Edge actually answers is read from the car at connect time
 * (see ObdConnection.getSupportedPids). The list here is just what we know how
 * to decode.
 */

export interface PidDef {
  /** Mode + PID as hex, e.g. "010C". */
  pid: string;
  name: string;
  /** Short label for small tiles. */
  short: string;
  unit: string;
  /** Number of data bytes after the mode and PID bytes. */
  bytes: number;
  decode: (d: number[]) => number;
}

const pct = (a: number) => (a * 100) / 255;
const trim = (a: number) => ((a - 128) * 100) / 128;
const word = (d: number[]) => d[0] * 256 + d[1];

export const PIDS: PidDef[] = [
  { pid: "0104", name: "Engine load", short: "Load", unit: "%", bytes: 1, decode: (d) => pct(d[0]) },
  { pid: "0105", name: "Coolant temperature", short: "Coolant", unit: "°C", bytes: 1, decode: (d) => d[0] - 40 },
  { pid: "0106", name: "Short term fuel trim, bank 1", short: "STFT B1", unit: "%", bytes: 1, decode: (d) => trim(d[0]) },
  { pid: "0107", name: "Long term fuel trim, bank 1", short: "LTFT B1", unit: "%", bytes: 1, decode: (d) => trim(d[0]) },
  { pid: "0108", name: "Short term fuel trim, bank 2", short: "STFT B2", unit: "%", bytes: 1, decode: (d) => trim(d[0]) },
  { pid: "0109", name: "Long term fuel trim, bank 2", short: "LTFT B2", unit: "%", bytes: 1, decode: (d) => trim(d[0]) },
  { pid: "010B", name: "Intake manifold pressure", short: "MAP", unit: "kPa", bytes: 1, decode: (d) => d[0] },
  { pid: "010C", name: "Engine speed", short: "RPM", unit: "rpm", bytes: 2, decode: (d) => word(d) / 4 },
  { pid: "010D", name: "Vehicle speed", short: "Speed", unit: "km/h", bytes: 1, decode: (d) => d[0] },
  { pid: "010E", name: "Ignition timing advance", short: "Timing", unit: "°", bytes: 1, decode: (d) => d[0] / 2 - 64 },
  { pid: "010F", name: "Intake air temperature", short: "IAT", unit: "°C", bytes: 1, decode: (d) => d[0] - 40 },
  { pid: "0110", name: "Mass air flow", short: "MAF", unit: "g/s", bytes: 2, decode: (d) => word(d) / 100 },
  { pid: "0111", name: "Throttle position", short: "Throttle", unit: "%", bytes: 1, decode: (d) => pct(d[0]) },
  // O2 sensors present (PID 13): bitmap, bank 1 sensors 1-4 in bits 0-3, bank 2 in bits 4-7.
  { pid: "0113", name: "Oxygen sensors present", short: "O2 present", unit: "bitmap", bytes: 1, decode: (d) => d[0] },
  // Narrowband O2 sensors. Byte A = volts * 200. Byte B (fuel trim, 0xFF = not used) is ignored here.
  // Sensor 1 sits before the catalytic converter, sensor 2 after it.
  { pid: "0114", name: "O2 sensor bank 1, sensor 1 (upstream)", short: "O2 B1S1", unit: "V", bytes: 2, decode: (d) => d[0] / 200 },
  { pid: "0115", name: "O2 sensor bank 1, sensor 2 (downstream)", short: "O2 B1S2", unit: "V", bytes: 2, decode: (d) => d[0] / 200 },
  { pid: "0118", name: "O2 sensor bank 2, sensor 1 (upstream)", short: "O2 B2S1", unit: "V", bytes: 2, decode: (d) => d[0] / 200 },
  { pid: "0119", name: "O2 sensor bank 2, sensor 2 (downstream)", short: "O2 B2S2", unit: "V", bytes: 2, decode: (d) => d[0] / 200 },
  { pid: "011F", name: "Time since engine start", short: "Run time", unit: "s", bytes: 2, decode: word },
  { pid: "0121", name: "Distance driven with check engine light on", short: "Dist MIL", unit: "km", bytes: 2, decode: word },
  { pid: "012F", name: "Fuel level", short: "Fuel", unit: "%", bytes: 1, decode: (d) => pct(d[0]) },
  { pid: "0131", name: "Distance since codes cleared", short: "Dist clr", unit: "km", bytes: 2, decode: word },
  { pid: "0133", name: "Barometric pressure", short: "Baro", unit: "kPa", bytes: 1, decode: (d) => d[0] },
  { pid: "0142", name: "Control module voltage", short: "Volts", unit: "V", bytes: 2, decode: (d) => word(d) / 1000 },
  { pid: "0143", name: "Absolute load", short: "Abs load", unit: "%", bytes: 2, decode: (d) => pct(word(d)) },
  { pid: "0144", name: "Commanded air-fuel equivalence ratio", short: "Lambda cmd", unit: "λ", bytes: 2, decode: (d) => word(d) / 32768 },
  { pid: "0145", name: "Relative throttle position", short: "Rel throttle", unit: "%", bytes: 1, decode: (d) => pct(d[0]) },
  { pid: "0146", name: "Outside air temperature", short: "Outside", unit: "°C", bytes: 1, decode: (d) => d[0] - 40 },
  { pid: "0147", name: "Absolute throttle position B", short: "Throttle B", unit: "%", bytes: 1, decode: (d) => pct(d[0]) },
  { pid: "0149", name: "Accelerator pedal position D", short: "Pedal D", unit: "%", bytes: 1, decode: (d) => pct(d[0]) },
  { pid: "014A", name: "Accelerator pedal position E", short: "Pedal E", unit: "%", bytes: 1, decode: (d) => pct(d[0]) },
  { pid: "014C", name: "Commanded throttle actuator", short: "Throttle cmd", unit: "%", bytes: 1, decode: (d) => pct(d[0]) },
  { pid: "015C", name: "Engine oil temperature", short: "Oil", unit: "°C", bytes: 1, decode: (d) => d[0] - 40 },
];

export const PID_BY_ID: Record<string, PidDef> = Object.fromEntries(PIDS.map((p) => [p.pid, p]));

/** A sensible default set to poll on the Edge. */
export const DEFAULT_LIVE_PIDS = ["010C", "010D", "0105", "0104", "0111", "0106", "0107", "0108", "0109", "0142", "012F", "010F"];

/**
 * Decode one mode 01 answer, e.g. [0x41, 0x0C, 0x1A, 0xF8] -> 1726 rpm.
 * Returns null if the message isn't for this PID or is too short.
 */
export function decodePid(def: PidDef, message: number[]): number | null {
  const pidByte = parseInt(def.pid.slice(2), 16);
  if (message[0] !== 0x41 || message[1] !== pidByte || message.length < 2 + def.bytes) return null;
  return def.decode(message.slice(2, 2 + def.bytes));
}

/**
 * Decode a "supported PIDs" bitmap answer (PID 00, 20, 40, ...).
 * [0x41, 0x00, A, B, C, D] -> ["0101", "0103", ...]. The last bit says whether
 * the next range (e.g. 0120) is supported too.
 */
export function decodeSupportedBitmap(message: number[], mode = 0x01): string[] {
  const base = message[1];
  const out: string[] = [];
  for (let byte = 0; byte < 4; byte++) {
    const v = message[2 + byte] ?? 0;
    for (let bit = 0; bit < 8; bit++) {
      if (v & (0x80 >> bit)) {
        const pid = base + byte * 8 + bit + 1;
        out.push(mode.toString(16).padStart(2, "0").toUpperCase() + pid.toString(16).padStart(2, "0").toUpperCase());
      }
    }
  }
  return out;
}

/** Monitor status (PID 0101): is the check engine light on and how many codes are stored. */
export function decodeMonitorStatus(message: number[]): { milOn: boolean; storedCodes: number } | null {
  if (message[0] !== 0x41 || message[1] !== 0x01 || message.length < 3) return null;
  return { milOn: (message[2] & 0x80) !== 0, storedCodes: message[2] & 0x7f };
}

export type UnitSystem = "metric" | "us";

/** Convert a decoded metric value for display. Returns the input unchanged for metric. */
export function toDisplayUnits(value: number, unit: string, system: UnitSystem): { value: number; unit: string } {
  if (system === "metric") return { value, unit };
  switch (unit) {
    case "km/h":
      return { value: value * 0.621371, unit: "mph" };
    case "km":
      return { value: value * 0.621371, unit: "mi" };
    case "°C":
      return { value: (value * 9) / 5 + 32, unit: "°F" };
    case "kPa":
      return { value: value * 0.145038, unit: "psi" };
    default:
      return { value, unit };
  }
}
