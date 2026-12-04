import { CODES } from './codes';
import type { DtcInfo } from './types';

const SYSTEM: Record<string, string> = { P: 'engine/transmission', C: 'chassis (brakes, steering, suspension)', B: 'body (airbags, locks, climate)', U: 'module network' };

const P_AREA: Record<string, string> = {
  '0': 'fuel, air or emissions', '1': 'fuel and air metering', '2': 'fuel injectors', '3': 'ignition or misfire',
  '4': 'emissions controls', '5': 'speed, idle or electrical', '6': 'engine computer', '7': 'transmission',
  '8': 'transmission', '9': 'transmission', A: 'hybrid system', B: 'hybrid system', C: 'hybrid system',
};

/** Looks up a code. Unknown codes get a generic explanation from the code's structure, flagged `generic`. */
export function explain(code: string): DtcInfo {
  const c = code.trim().toUpperCase();
  const known = CODES[c];
  if (known) return { code: c, ...known };

  const system = SYSTEM[c[0]] ?? 'unknown system';
  const ford = c[1] === '1' || c[1] === '3';
  const area = c[0] === 'P' ? P_AREA[c[2]] : undefined;
  const parts = [`A ${ford ? 'Ford-specific' : 'standard'} ${system} code`];
  if (area) parts.push(`in the ${area} area`);
  return {
    code: c,
    title: ford ? 'Ford-specific code' : 'Code not in our list yet',
    plain: `${parts.join(' ')}. We don't have a plain-English explanation for this one yet. Search the code with "Ford Edge" to learn more.`,
    severity: 'medium',
    driving: 'Unknown. If the car drives normally and no warning light is flashing, it is usually OK to drive while you look it up.',
    causes: [],
    generic: true,
  };
}
