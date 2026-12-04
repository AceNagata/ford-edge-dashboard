import type { LiveSample } from './types';

export interface Point { t: number; v: number }

/** Rolling time window of samples per PID. Not React state: mutated in place, read on each frame. */
export class SampleBuffer {
  private series = new Map<string, Point[]>();
  constructor(public windowMs = 60_000) {}

  push(s: LiveSample) {
    let arr = this.series.get(s.pid);
    if (!arr) this.series.set(s.pid, (arr = []));
    arr.push({ t: s.t, v: s.value });
    const cutoff = s.t - this.windowMs;
    let drop = 0;
    while (drop < arr.length && arr[drop].t < cutoff) drop++;
    if (drop) arr.splice(0, drop);
  }

  get(pid: string): Point[] { return this.series.get(pid) ?? []; }

  latest(pid: string): number | undefined {
    const arr = this.series.get(pid);
    return arr && arr.length ? arr[arr.length - 1].v : undefined;
  }

  /** Points within the last `ms` milliseconds of the newest sample for this PID. */
  recent(pid: string, ms: number): Point[] {
    const arr = this.get(pid);
    if (!arr.length) return arr;
    const cutoff = arr[arr.length - 1].t - ms;
    return arr.filter((p) => p.t >= cutoff);
  }

  clear() { this.series.clear(); }
}
