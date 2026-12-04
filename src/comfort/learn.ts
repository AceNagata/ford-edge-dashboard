import { payloadKey } from "./frames";
import { isBlockedId } from "./guard";
import type { CanFrame } from "./types";

/**
 * Learn mode: compare a quiet "baseline" recording (nobody touching the panel)
 * with a recording made while one button is pressed, and list the messages
 * that look like that button.
 *
 * Two kinds of message usually show up:
 *  - "new": an id that never appeared in the baseline. Often a button event,
 *    which is the best thing to replay.
 *  - "changed": an id that was there all along but carried a value it never
 *    had in the baseline. Often the panel's status report (set temperature,
 *    fan speed). Replaying a status report usually does nothing, because the
 *    panel keeps sending its own; it's still useful for reading the climate.
 */

export interface Candidate {
  id: number;
  kind: "new" | "changed";
  /** Distinct new payloads, in the order they appeared (max 4). */
  frames: number[][];
  /** For "changed": which byte positions differ from the usual baseline value. */
  changedBytes: number[];
  /** How many times it was seen during the press. */
  count: number;
  /** Higher is more likely to be the button. */
  score: number;
  /** Diagnostic id (0x700-0x7FF): shown for information, can never be saved or sent. */
  blocked: boolean;
}

function mostCommon(payloads: number[][]): number[] | null {
  const counts = new Map<string, { n: number; p: number[] }>();
  for (const p of payloads) {
    const k = payloadKey(p);
    const c = counts.get(k) ?? { n: 0, p };
    c.n++;
    counts.set(k, c);
  }
  let best: { n: number; p: number[] } | null = null;
  for (const c of counts.values()) if (!best || c.n > best.n) best = c;
  return best?.p ?? null;
}

export function findCandidates(baseline: CanFrame[], press: CanFrame[], limit = 10): Candidate[] {
  const base = new Map<number, { keys: Set<string>; payloads: number[][] }>();
  for (const f of baseline) {
    const b = base.get(f.id) ?? { keys: new Set(), payloads: [] };
    b.keys.add(payloadKey(f.data));
    b.payloads.push(f.data);
    base.set(f.id, b);
  }

  const noisy = noisyIds(baseline);
  const byId = new Map<number, CanFrame[]>();
  for (const f of press) if (!noisy.has(f.id)) byId.set(f.id, [...(byId.get(f.id) ?? []), f]);

  const out: Candidate[] = [];
  for (const [id, frames] of byId) {
    const b = base.get(id);
    const seen = new Set<string>();
    const fresh: number[][] = [];
    for (const f of frames) {
      const k = payloadKey(f.data);
      if (b?.keys.has(k) || seen.has(k)) continue;
      seen.add(k);
      fresh.push(f.data);
    }
    if (fresh.length === 0) continue;
    const kind = b ? "changed" : "new";
    const usual = b ? mostCommon(b.payloads) : null;
    const changedBytes = usual
      ? [...new Set(fresh.flatMap((p) => p.map((v, i) => (v !== usual[i] ? i : -1)).filter((i) => i >= 0)))].sort((a, b) => a - b)
      : [];
    // New ids beat changed ones; few distinct values beat many (a counter or
    // checksum changes constantly and isn't a button).
    const score = (kind === "new" ? 100 : 50) - Math.min(40, (fresh.length - 1) * 8) - (changedBytes.length > 3 ? 20 : 0);
    out.push({ id, kind, frames: fresh.slice(0, 4), changedBytes, count: frames.length, score, blocked: isBlockedId(id) });
  }
  return out.sort((a, b) => b.score - a.score || a.id - b.id).slice(0, limit);
}

/** Ids that change in every baseline frame: counters, clocks, sensor noise. Useful to hide. */
export function noisyIds(baseline: CanFrame[]): Set<number> {
  const byId = new Map<number, Set<string>>();
  const counts = new Map<number, number>();
  for (const f of baseline) {
    byId.set(f.id, (byId.get(f.id) ?? new Set()).add(payloadKey(f.data)));
    counts.set(f.id, (counts.get(f.id) ?? 0) + 1);
  }
  const noisy = new Set<number>();
  for (const [id, keys] of byId) if ((counts.get(id) ?? 0) >= 4 && keys.size >= (counts.get(id) ?? 0) * 0.8) noisy.add(id);
  return noisy;
}
