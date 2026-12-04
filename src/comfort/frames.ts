import type { CanFrame } from "./types";

export const hex = (n: number, width = 2) => n.toString(16).toUpperCase().padStart(width, "0");
export const idHex = (id: number) => hex(id, 3);
export const dataHex = (data: number[], sep = " ") => data.map((b) => hex(b)).join(sep);
export const frameText = (f: { id: number; data: number[] }) => `${idHex(f.id)}  ${dataHex(f.data)}`;
export const payloadKey = (data: number[]) => dataHex(data, "");

/**
 * Parse one line of adapter monitor output with headers and spaces on
 * (ATH1, ATS1, ATD0), e.g. "3A1 01 02 03 04 05 06 07 08". Returns null for
 * anything else ("<RX ERROR", "BUFFER FULL", blank lines, 29-bit ids).
 */
export function parseMonitorLine(line: string, t = Date.now()): CanFrame | null {
  const m = /^([0-9A-F]{3})((?:\s+[0-9A-F]{2}){0,8})\s*$/i.exec(line.trim());
  if (!m) return null;
  const id = parseInt(m[1], 16);
  if (id > 0x7ff) return null;
  const data = m[2].trim() ? m[2].trim().split(/\s+/).map((b) => parseInt(b, 16)) : [];
  return { id, data, t };
}

/** candump-style text, so a capture can be opened in SavvyCAN or similar tools. */
export function toCandump(frames: CanFrame[], iface = "mscan"): string {
  return frames.map((f) => `(${(f.t / 1000).toFixed(6)}) ${iface} ${idHex(f.id)}#${payloadKey(f.data)}`).join("\n");
}
