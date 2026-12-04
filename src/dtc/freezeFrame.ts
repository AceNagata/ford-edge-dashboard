import { bytesToCode, parseFrames } from './decode';
import type { FreezeFrame, FreezeFrameValue, SendCommand } from './types';

interface PidDef {
  name: string;
  unit: string;
  bytes: number;
  decode: (d: number[]) => number | string;
}

const FUEL_SYSTEM: Record<number, string> = {
  1: 'Open loop (engine cold)',
  2: 'Closed loop (normal)',
  4: 'Open loop (heavy load or decel)',
  8: 'Open loop (system fault)',
  16: 'Closed loop (sensor fault)',
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Freeze-frame PIDs worth showing, in display order. Standard SAE J1979 formulas. */
export const FREEZE_FRAME_PIDS: Record<number, PidDef> = {
  0x03: { name: 'Fuel system', unit: '', bytes: 2, decode: (d) => FUEL_SYSTEM[d[0]] ?? `Status ${d[0]}` },
  0x04: { name: 'Engine load', unit: '%', bytes: 1, decode: (d) => round1((d[0] * 100) / 255) },
  0x05: { name: 'Coolant temp', unit: '°F', bytes: 1, decode: (d) => Math.round((d[0] - 40) * 1.8 + 32) },
  0x06: { name: 'Short term fuel trim, bank 1', unit: '%', bytes: 1, decode: (d) => round1((d[0] - 128) * 100 / 128) },
  0x07: { name: 'Long term fuel trim, bank 1', unit: '%', bytes: 1, decode: (d) => round1((d[0] - 128) * 100 / 128) },
  0x08: { name: 'Short term fuel trim, bank 2', unit: '%', bytes: 1, decode: (d) => round1((d[0] - 128) * 100 / 128) },
  0x09: { name: 'Long term fuel trim, bank 2', unit: '%', bytes: 1, decode: (d) => round1((d[0] - 128) * 100 / 128) },
  0x0b: { name: 'Intake pressure', unit: 'kPa', bytes: 1, decode: (d) => d[0] },
  0x0c: { name: 'Engine speed', unit: 'rpm', bytes: 2, decode: (d) => Math.round((d[0] * 256 + d[1]) / 4) },
  0x0d: { name: 'Vehicle speed', unit: 'mph', bytes: 1, decode: (d) => Math.round(d[0] * 0.621371) },
  0x0e: { name: 'Ignition timing', unit: '° BTDC', bytes: 1, decode: (d) => d[0] / 2 - 64 },
  0x0f: { name: 'Intake air temp', unit: '°F', bytes: 1, decode: (d) => Math.round((d[0] - 40) * 1.8 + 32) },
  0x10: { name: 'Air flow (MAF)', unit: 'g/s', bytes: 2, decode: (d) => round1((d[0] * 256 + d[1]) / 100) },
  0x11: { name: 'Throttle position', unit: '%', bytes: 1, decode: (d) => round1((d[0] * 100) / 255) },
  0x1f: { name: 'Time since start', unit: 's', bytes: 2, decode: (d) => d[0] * 256 + d[1] },
  0x42: { name: 'Battery / module voltage', unit: 'V', bytes: 2, decode: (d) => round1((d[0] * 256 + d[1]) / 1000) },
};

/** Decodes a mode 02 answer ("42 <pid> <frame> <data...>") for one PID. Returns undefined for NO DATA. */
export function decodeFreezeFrameValue(raw: string, pid: number): FreezeFrameValue | undefined {
  const def = FREEZE_FRAME_PIDS[pid];
  if (!def) return undefined;
  const frame = parseFrames(raw, 0x02).find((f) => f.bytes[1] === pid);
  if (!frame || frame.bytes.length < 3 + def.bytes) return undefined;
  return { pid, name: def.name, unit: def.unit, value: def.decode(frame.bytes.slice(3, 3 + def.bytes)) };
}

/** Decodes "42 02 00 01 71" -> "P0171". Returns undefined when no freeze frame is stored. */
export function decodeFreezeFrameTrigger(raw: string): string | undefined {
  const frame = parseFrames(raw, 0x02).find((f) => f.bytes[1] === 0x02);
  if (!frame || frame.bytes.length < 5) return undefined;
  const [a, b] = frame.bytes.slice(3, 5);
  return a === 0 && b === 0 ? undefined : bytesToCode(a, b);
}

/** Reads the freeze frame (frame 0) one PID at a time. Returns undefined if the car has none stored. */
export async function readFreezeFrame(send: SendCommand): Promise<FreezeFrame | undefined> {
  const triggerCode = decodeFreezeFrameTrigger(await send('020200'));
  if (!triggerCode) return undefined;
  const values: FreezeFrameValue[] = [];
  for (const pid of Object.keys(FREEZE_FRAME_PIDS).map(Number)) {
    const pidHex = pid.toString(16).toUpperCase().padStart(2, '0');
    try {
      const v = decodeFreezeFrameValue(await send(`02${pidHex}00`), pid);
      if (v) values.push(v);
    } catch {
      // One unsupported PID should not lose the rest of the snapshot.
    }
  }
  return { triggerCode, values };
}
