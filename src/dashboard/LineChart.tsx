import { useEffect, useRef, useState } from 'react';
import type { Point } from './buffer';

export interface Series {
  key: string;
  label: string;
  /** CSS var name holding the series color, e.g. "--series-1". */
  color: string;
  points: Point[];
}

interface Props {
  title: string;
  unit: string;
  series: Series[];
  yMin: number;
  yMax: number;
  windowMs: number;
  now: number;
  /** Optional horizontal reference band (e.g. healthy range). */
  band?: { from: number; to: number; label: string };
  /** Optional reference line (e.g. 0% trim, 0.45 V O2 switch point). */
  refLine?: number;
  digits?: number;
  note?: string;
  /** Gridline spacing in y units; defaults to 4 even divisions. */
  tickStep?: number;
}

const PAD = { l: 40, r: 10, t: 8, b: 22 };

export function LineChart({ title, unit, series, yMin, yMax, windowMs, now, band, refLine, digits = 1, note, tickStep }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [size, setSize] = useState({ w: 300, h: 160 });

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(200, e.contentRect.width), h: 160 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const plotW = size.w - PAD.l - PAD.r, plotH = size.h - PAD.t - PAD.b;
  const x = (t: number) => PAD.l + plotW * (1 - (now - t) / windowMs);
  const y = (v: number) => PAD.t + plotH * (1 - (clamp(v, yMin, yMax) - yMin) / (yMax - yMin));

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = size.w * dpr; c.height = size.h * dpr;
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(c);
    const v = (n: string) => css.getPropertyValue(n).trim();
    g.clearRect(0, 0, size.w, size.h);

    if (band) {
      g.fillStyle = v('--band');
      g.fillRect(PAD.l, y(band.to), plotW, y(band.from) - y(band.to));
    }
    // grid + y ticks
    g.font = '11px system-ui, sans-serif';
    g.fillStyle = v('--text-secondary');
    g.textAlign = 'right'; g.textBaseline = 'middle';
    const step = tickStep ?? (yMax - yMin) / 4;
    for (let val = Math.ceil(yMin / step - 1e-9) * step; val <= yMax + 1e-9; val += step) {
      const yy = Math.round(y(val)) + 0.5;
      g.strokeStyle = v('--grid'); g.lineWidth = 1;
      g.beginPath(); g.moveTo(PAD.l, yy); g.lineTo(PAD.l + plotW, yy); g.stroke();
      g.fillText(fmt(val), PAD.l - 6, yy);
    }
    if (refLine !== undefined) {
      const yy = Math.round(y(refLine)) + 0.5;
      g.strokeStyle = v('--axis'); g.setLineDash([4, 3]);
      g.beginPath(); g.moveTo(PAD.l, yy); g.lineTo(PAD.l + plotW, yy); g.stroke();
      g.setLineDash([]);
    }
    // x ticks: seconds ago
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (let s = 0; s <= windowMs / 1000; s += 15) {
      const xx = x(now - s * 1000);
      g.fillText(s === 0 ? 'now' : `-${s}s`, xx, PAD.t + plotH + 6);
    }
    // series
    g.save();
    g.beginPath(); g.rect(PAD.l, PAD.t, plotW, plotH); g.clip();
    g.lineWidth = 2; g.lineJoin = 'round'; g.lineCap = 'round';
    for (const s of series) {
      if (s.points.length < 2) continue;
      g.strokeStyle = v(s.color);
      g.beginPath();
      s.points.forEach((p, i) => (i ? g.lineTo(x(p.t), y(p.v)) : g.moveTo(x(p.t), y(p.v))));
      g.stroke();
    }
    g.restore();
    // crosshair
    if (hoverX !== null) {
      g.strokeStyle = v('--axis'); g.lineWidth = 1;
      g.beginPath(); g.moveTo(hoverX + 0.5, PAD.t); g.lineTo(hoverX + 0.5, PAD.t + plotH); g.stroke();
      const t = now - ((PAD.l + plotW - hoverX) / plotW) * windowMs;
      for (const s of series) {
        const p = nearest(s.points, t);
        if (!p) continue;
        g.fillStyle = v(s.color); g.strokeStyle = v('--surface-1'); g.lineWidth = 2;
        g.beginPath(); g.arc(x(p.t), y(p.v), 4, 0, Math.PI * 2); g.fill(); g.stroke();
      }
    }
  });

  const hoverT = hoverX === null ? null : now - ((PAD.l + plotW - hoverX) / plotW) * windowMs;
  const tip = hoverT === null ? null : series.map((s) => ({ s, p: nearest(s.points, hoverT) })).filter((r) => r.p);

  return (
    <section className="chart card">
      <header>
        <h3>{title} <span className="unit">({unit})</span></h3>
        <ul className="legend">
          {series.map((s) => (
            <li key={s.key}><i style={{ background: `var(${s.color})` }} />{s.label}
              <b>{s.points.length ? s.points[s.points.length - 1].v.toFixed(digits) : '--'}</b></li>
          ))}
        </ul>
      </header>
      <div className="plot" ref={wrap}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - r.left;
          setHoverX(px >= PAD.l && px <= PAD.l + plotW ? px : null);
        }}
        onPointerLeave={() => setHoverX(null)}>
        <canvas ref={canvas} style={{ width: size.w, height: size.h }} role="img"
          aria-label={`${title} over the last ${windowMs / 1000} seconds`} />
        {tip && tip.length > 0 && hoverX !== null && (
          <div className="tooltip" style={{ left: Math.min(hoverX + 12, size.w - 150), top: 8 }}>
            <div className="tt-time">{((now - hoverT!) / 1000).toFixed(1)} s ago</div>
            {tip.map(({ s, p }) => (
              <div key={s.key}><i style={{ background: `var(${s.color})` }} />{s.label} <b>{p!.v.toFixed(digits)} {unit}</b></div>
            ))}
          </div>
        )}
      </div>
      {band && <p className="note">Shaded area: {band.label}</p>}
      {note && <p className="note">{note}</p>}
    </section>
  );
}

function nearest(pts: Point[], t: number): Point | undefined {
  if (!pts.length) return undefined;
  let lo = 0, hi = pts.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (pts[m].t < t) lo = m + 1; else hi = m; }
  const a = pts[Math.max(0, lo - 1)], b = pts[lo];
  const p = Math.abs(a.t - t) < Math.abs(b.t - t) ? a : b;
  return Math.abs(p.t - t) < 2000 ? p : undefined;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(Number.isInteger(v) ? 0 : 2));
