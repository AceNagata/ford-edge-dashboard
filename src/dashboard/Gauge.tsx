import type { Display } from './pids';
import { decimals } from './pids';
import { Icon } from '../components/Icon';

export interface Zone { from: number; to: number; level: 'warning' | 'critical' }

interface Props {
  label: string;
  display?: Display;
  zones?: Zone[];
  help: string;
  guessNote?: string;
}

const START = 135, SWEEP = 270; // degrees clockwise from 3 o'clock: open at the bottom
const R = 52, CX = 60, CY = 60;

function polar(deg: number, r = R) {
  const a = (deg * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
}
function arc(from: number, to: number, r = R) {
  const [x1, y1] = polar(from, r), [x2, y2] = polar(to, r);
  const large = to - from > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

export function Gauge({ label, display, zones = [], help, guessNote }: Props) {
  const has = display !== undefined && Number.isFinite(display.value);
  const frac = has ? clamp((display!.value - display!.min) / (display!.max - display!.min)) : 0;
  const zoneLevel = has ? zones.find((z) => display!.value >= z.from && display!.value < z.to)?.level : undefined;
  const toDeg = (v: number) => START + SWEEP * clamp((v - display!.min) / (display!.max - display!.min));

  return (
    <figure className="gauge" title={help}>
      <svg viewBox="0 0 120 104" role="img" aria-label={has ? `${label} ${display!.value.toFixed(decimals(display!.unit))} ${display!.unit}` : `${label}: no data`}>
        <path d={arc(START, START + SWEEP)} className="gauge-track" />
        {has && zones.map((z, i) => (
          <path key={i} d={arc(toDeg(z.from), toDeg(z.to), R + 6)} className={`gauge-zone ${z.level}`} />
        ))}
        {has && frac > 0.002 && <path d={arc(START, START + SWEEP * frac)} className={`gauge-fill ${zoneLevel ?? ''}`} />}
        <text x={CX} y={CY + 2} className="gauge-value">{has ? display!.value.toFixed(decimals(display!.unit)) : '--'}</text>
        <text x={CX} y={CY + 18} className="gauge-unit">{display?.unit ?? ''}</text>
      </svg>
      <figcaption>
        {label}
        {zoneLevel && <span className={`badge ${zoneLevel}`}>{zoneLevel === 'critical' ? <><Icon name="alert" size={11} /> High</> : 'Check'}</span>}
        {guessNote && <span className="guess" title={guessNote}>guess</span>}
      </figcaption>
    </figure>
  );
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
