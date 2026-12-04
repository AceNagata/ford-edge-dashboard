import type { SampleBuffer, Point } from './buffer';

export type Level = 'good' | 'info' | 'warning' | 'critical';

export interface Finding {
  id: string;
  level: Level;
  title: string;
  detail: string;
  /** True when the threshold is a general rule of thumb, not a Ford spec. */
  guess?: boolean;
}

/**
 * Plain-English checks on the live data. These are rules of thumb used by
 * mechanics for most gasoline engines. They point at where to look; they do
 * not replace a proper diagnosis.
 */
export function analyze(buf: SampleBuffer): Finding[] {
  const out: Finding[] = [];
  const rpm = buf.latest('010C');
  const running = rpm !== undefined && rpm > 400;

  // ---- Coolant
  const ect = buf.latest('0105');
  if (ect !== undefined) {
    if (ect >= 112) out.push({ id: 'ect', level: 'critical', title: 'Engine is overheating',
      detail: `Coolant is ${f(ect)}. Pull over and turn the engine off. Check coolant level only once it has cooled down; never open a hot radiator cap. The Edge's fail-safe cooling may also limit power and switch off the A/C when it overheats (Owner's Guide p.293).` });
    else if (ect >= 106) out.push({ id: 'ect', level: 'warning', title: 'Engine running hot',
      detail: `Coolant is ${f(ect)}, above the usual 90 to 105 °C band. Watch it; check coolant level, radiator fans and for leaks.`, guess: true });
    else if (running && ect < 70) out.push({ id: 'ect', level: 'info', title: 'Engine still warming up',
      detail: `Coolant is ${f(ect)}. Fuel trims and O2 readings are less meaningful until it reaches about 85 °C. If it never gets there after 15 minutes of driving, the thermostat may be stuck open.` });
    else if (ect >= 80) out.push({ id: 'ect', level: 'good', title: 'Coolant temperature normal', detail: `${f(ect)}.` });
  }

  // ---- Charging
  const volts = buf.latest('0142');
  if (volts !== undefined) {
    if (running && volts < 13.0) out.push({ id: 'volt', level: 'warning', title: 'Battery not charging well',
      detail: `${volts.toFixed(1)} V with the engine running. Normal is about 13.5 to 14.8 V. Have the alternator, battery and belt checked.` });
    else if (volts > 15.2) out.push({ id: 'volt', level: 'warning', title: 'Charging voltage high',
      detail: `${volts.toFixed(1)} V. Above about 15 V can damage the battery; the alternator regulator may be faulty.` });
    else if (!running && volts < 12.2) out.push({ id: 'volt', level: 'warning', title: 'Battery low',
      detail: `${volts.toFixed(1)} V with the engine off. A healthy, charged battery rests around 12.6 V.` });
    else out.push({ id: 'volt', level: 'good', title: 'Charging system normal', detail: `${volts.toFixed(1)} V.` });
  }

  // ---- Fuel trims (only meaningful once warm)
  const warm = ect === undefined || ect >= 75;
  const total = (s: string, l: string) => {
    const a = avg(buf.recent(s, 10_000)), b = buf.latest(l);
    return a === undefined || b === undefined ? undefined : a + b;
  };
  const t1 = total('0106', '0107');
  const t2 = total('0108', '0109');
  if (running && warm && (t1 !== undefined || t2 !== undefined)) {
    const lean = (t?: number) => t !== undefined && t > 10;
    const rich = (t?: number) => t !== undefined && t < -10;
    const both = `bank 1 ${sign(t1)}, bank 2 ${sign(t2)}`;
    if (lean(t1) && lean(t2)) out.push({ id: 'trim', level: 'warning', title: 'Both banks running lean',
      detail: `The computer is adding extra fuel on both sides (${both}). Common causes that affect both banks: a vacuum leak, a dirty mass air flow sensor, or low fuel pressure. If trims drop toward 0 when revving to 2500 rpm, a vacuum leak is more likely.`, guess: true });
    else if (rich(t1) && rich(t2)) out.push({ id: 'trim', level: 'warning', title: 'Both banks running rich',
      detail: `The computer is pulling fuel on both sides (${both}). Look at a leaking injector, high fuel pressure, or a mass air flow sensor reading high.`, guess: true });
    else if (lean(t1) || lean(t2) || rich(t1) || rich(t2)) out.push({ id: 'trim', level: 'warning', title: 'One bank out of balance',
      detail: `Total fuel correction: ${both}. A problem on only one side points at something specific to that bank: an intake gasket leak, an injector, or that bank's upstream O2 sensor. Bank 1 is the side with cylinder 1.`, guess: true });
    else out.push({ id: 'trim', level: 'good', title: 'Fuel trims healthy', detail: `Total fuel correction: ${both}, within ±10%.` });
  }

  // ---- O2 sensors (narrowband): upstream should switch, downstream should be steady.
  if (running && warm) {
    for (const [up, down, bank] of [['0114', '0115', 1], ['0118', '0119', 2]] as const) {
      const u = buf.recent(up, 20_000);
      if (u.length < 15) continue;
      const uSw = crossings(u, 0.45);
      const range = spread(u);
      if (range < 0.3) out.push({ id: `o2u${bank}`, level: 'warning', title: `Bank ${bank} upstream O2 sensor looks lazy`,
        detail: `It has stayed between ${min(u).toFixed(2)} and ${max(u).toFixed(2)} V for 20 seconds instead of swinging between about 0.1 and 0.9 V. The sensor may be worn, or the engine may be stuck lean or rich.`, guess: true });
      const d = buf.recent(down, 20_000);
      if (d.length >= 15 && uSw >= 4) {
        const dSw = crossings(d, 0.45);
        if (dSw >= uSw * 0.7) out.push({ id: `cat${bank}`, level: 'warning', title: `Bank ${bank} catalytic converter may be worn`,
          detail: `The downstream sensor is switching almost as often as the upstream one (${dSw} vs ${uSw} times in 20 s). A healthy converter smooths this out. This is how the P0420/P0430 codes are set.`, guess: true });
      }
    }
  }

  return out;
}

const f = (c: number) => `${Math.round(c)} °C (${Math.round((c * 9) / 5 + 32)} °F)`;
const sign = (v?: number) => (v === undefined ? 'n/a' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);
const avg = (p: Point[]) => (p.length ? p.reduce((s, x) => s + x.v, 0) / p.length : undefined);
const min = (p: Point[]) => Math.min(...p.map((x) => x.v));
const max = (p: Point[]) => Math.max(...p.map((x) => x.v));
const spread = (p: Point[]) => max(p) - min(p);

/** Count how many times the signal crosses a threshold. */
export function crossings(p: Point[], th: number): number {
  let n = 0;
  for (let i = 1; i < p.length; i++) if ((p[i - 1].v < th) !== (p[i].v < th)) n++;
  return n;
}
