import type { Dtc, DtcKind } from './types';

const LETTERS = ['P', 'C', 'B', 'U'];

/** Turns the two raw bytes of a DTC into its text form: 0x01 0x71 -> "P0171". */
export function bytesToCode(a: number, b: number): string {
  const letter = LETTERS[(a >> 6) & 0x3];
  const d1 = (a >> 4) & 0x3;
  const rest = ((a & 0x0f) << 8) | b;
  return `${letter}${d1}${rest.toString(16).toUpperCase().padStart(3, '0')}`;
}

export class ObdError extends Error {}

const ERROR_MARKERS = ['UNABLE TO CONNECT', 'CAN ERROR', 'BUS ERROR', 'BUS BUSY', 'FB ERROR', 'DATA ERROR', 'STOPPED', '?'];

export interface Frame {
  /** CAN header (e.g. "7E8") when the adapter has headers turned on. */
  ecu?: string;
  bytes: number[];
}

/**
 * Splits raw ELM327 text into one byte array per answering ECU.
 * Handles: echo, "SEARCHING...", "NO DATA", spaces on/off, headers on/off,
 * and ISO-TP multi-frame answers ("00A" / "0: 43 ..." / "1: ...").
 * Returns [] for NO DATA. Throws ObdError on adapter/bus errors.
 */
export function parseFrames(raw: string, expectedMode: number): Frame[] {
  const lines = raw
    .replace(/>/g, '')
    .split(/[\r\n]+/)
    .map((l) => l.trim().toUpperCase())
    .filter((l) => l && !l.startsWith('SEARCHING') && !l.startsWith('BUS INIT'));

  if (lines.some((l) => l.includes('NO DATA'))) return [];
  const err = lines.find((l) => ERROR_MARKERS.some((m) => l === m || (m.length > 1 && l.includes(m))));
  if (err) throw new ObdError(`Adapter error: ${err}`);

  const responseId = 0x40 + expectedMode;
  // Headers on: frames from the same ECU are joined by header.
  // Headers off: each single-frame line is its own message, and "0:"/"1:" lines form one multi-frame message.
  const out: Frame[] = [];
  const byEcu = new Map<string, Frame>();
  let multi: Frame | undefined;
  const endMulti = () => { if (multi) out.push(multi); multi = undefined; };

  for (const line of lines) {
    const compact = line.replace(/\s+/g, '');
    // ISO-TP length line like "00A" (headers off): starts a new multi-frame message.
    if (/^[0-9A-F]{3}$/.test(compact)) { endMulti(); multi = { bytes: [] }; continue; }
    const mf = /^([0-9A-F]):([0-9A-F]+)$/.exec(compact);
    if (mf) { (multi ??= { bytes: [] }).bytes.push(...hexBytes(mf[2])); continue; }
    if (!/^[0-9A-F]+$/.test(compact)) continue;
    endMulti();

    // Headers on (11-bit CAN): "7E8 06 43 02 01 71 01 74" -> 3-nibble header then PCI byte.
    if (compact.length % 2 === 1 && /^7E[8-F]/.test(compact)) {
      const ecu = compact.slice(0, 3);
      let bytes = hexBytes(compact.slice(3));
      const pci = bytes[0];
      if (pci >> 4 === 0) bytes = bytes.slice(1, 1 + (pci & 0x0f)); // single frame
      else if (pci >> 4 === 1) bytes = bytes.slice(2);               // first frame
      else if (pci >> 4 === 2) bytes = bytes.slice(1);               // consecutive frame
      const f = byEcu.get(ecu);
      if (f) f.bytes.push(...bytes);
      else { const nf = { ecu, bytes }; byEcu.set(ecu, nf); out.push(nf); }
      continue;
    }
    const bytes = hexBytes(compact);
    // Skip an echo of the request itself (e.g. "03" or "020C00").
    if (out.length === 0 && bytes[0] === expectedMode && bytes.length <= 3) continue;
    out.push({ bytes });
  }
  endMulti();

  return out
    .map((f) => {
      const i = f.bytes.indexOf(responseId);
      return { ...f, bytes: i >= 0 ? f.bytes.slice(i) : [] };
    })
    .filter((f) => f.bytes.length > 0);
}

function hexBytes(hex: string): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < hex.length; i += 2) out.push(parseInt(hex.slice(i, i + 2), 16));
  return out;
}

const MODE_FOR_KIND: Record<DtcKind, number> = { stored: 0x03, pending: 0x07, permanent: 0x0a };

/**
 * Decodes a mode 03 / 07 / 0A answer into a list of codes.
 * `can` (default true): the 2009 Edge talks CAN, where the first data byte is the code count.
 * Older K-line/J1850 cars send no count and pad with 00 00.
 */
export function decodeDtcResponse(raw: string, kind: DtcKind, can = true): Dtc[] {
  const mode = MODE_FOR_KIND[kind];
  const out: Dtc[] = [];
  const seen = new Set<string>();
  for (const frame of parseFrames(raw, mode)) {
    let data = frame.bytes.slice(1);
    if (can) {
      const count = data[0] ?? 0;
      data = data.slice(1, 1 + count * 2);
    }
    for (let i = 0; i + 1 < data.length; i += 2) {
      if (data[i] === 0 && data[i + 1] === 0) continue;
      const code = bytesToCode(data[i], data[i + 1]);
      const key = `${frame.ecu ?? ''}:${code}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ code, kind, ecu: frame.ecu });
    }
  }
  return out;
}

export { MODE_FOR_KIND };
