import { describe, expect, it } from 'vitest';
import { SampleBuffer } from './buffer';
import { analyze, crossings } from './health';

function fill(buf: SampleBuffer, pid: string, f: (i: number) => number, n = 40, step = 500) {
  for (let i = 0; i < n; i++) buf.push({ pid, value: f(i), unit: '', t: i * step });
}
const base = () => {
  const b = new SampleBuffer();
  fill(b, '010C', () => 700);
  fill(b, '0105', () => 95);
  return b;
};

describe('analyze', () => {
  it('flags overheating as critical', () => {
    const b = base();
    fill(b, '0105', () => 115);
    expect(analyze(b).find((f) => f.id === 'ect')?.level).toBe('critical');
  });

  it('calls both banks lean when total trims exceed +10%', () => {
    const b = base();
    for (const p of ['0106', '0108']) fill(b, p, () => 3);
    for (const p of ['0107', '0109']) fill(b, p, () => 12);
    expect(analyze(b).find((f) => f.id === 'trim')?.title).toMatch(/Both banks running lean/);
  });

  it('calls out a single bank', () => {
    const b = base();
    for (const p of ['0106', '0108']) fill(b, p, () => 0);
    fill(b, '0107', () => 15); fill(b, '0109', () => 1);
    expect(analyze(b).find((f) => f.id === 'trim')?.title).toMatch(/One bank/);
  });

  it('says trims are healthy inside ±10%', () => {
    const b = base();
    for (const p of ['0106', '0107', '0108', '0109']) fill(b, p, () => 2);
    expect(analyze(b).find((f) => f.id === 'trim')?.level).toBe('good');
  });

  it('flags low charging voltage only with the engine running', () => {
    const b = base();
    fill(b, '0142', () => 12.5);
    expect(analyze(b).find((f) => f.id === 'volt')?.level).toBe('warning');
    const off = new SampleBuffer();
    fill(off, '0142', () => 12.5);
    expect(analyze(off).find((f) => f.id === 'volt')?.level).toBe('good');
  });

  it('flags a worn catalyst when downstream switches like upstream', () => {
    const b = base();
    const sw = (i: number) => (i % 2 ? 0.8 : 0.1);
    fill(b, '0114', sw); fill(b, '0115', sw);
    expect(analyze(b).some((f) => f.id === 'cat1')).toBe(true);
  });

  it('does not flag a healthy catalyst', () => {
    const b = base();
    fill(b, '0114', (i) => (i % 2 ? 0.8 : 0.1)); fill(b, '0115', () => 0.7);
    expect(analyze(b).some((f) => f.id.startsWith('cat') || f.id.startsWith('o2u'))).toBe(false);
  });

  it('flags a lazy upstream sensor', () => {
    const b = base();
    fill(b, '0114', () => 0.45);
    expect(analyze(b).some((f) => f.id === 'o2u1')).toBe(true);
  });
});

describe('crossings', () => {
  it('counts threshold crossings', () => {
    expect(crossings([0.1, 0.8, 0.1, 0.8].map((v, t) => ({ t, v })), 0.45)).toBe(3);
  });
});

describe('SampleBuffer', () => {
  it('drops samples older than the window', () => {
    const b = new SampleBuffer(1000);
    for (let t = 0; t <= 3000; t += 500) b.push({ pid: 'x', value: t, unit: '', t });
    expect(b.get('x').map((p) => p.t)).toEqual([2000, 2500, 3000]);
  });
});
