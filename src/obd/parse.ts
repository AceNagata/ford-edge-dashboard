/**
 * Turning raw ELM327 text into clean responses and byte arrays.
 *
 * The ELM327 answers each command with some text and ends with a ">" prompt.
 * Depending on settings the text can contain the echoed command, spaces between
 * bytes, "SEARCHING..." while it hunts for the protocol, and for long answers
 * (VIN, many trouble codes) ISO-TP multi-frame lines like:
 *
 *   014
 *   0: 49 02 01 53 49 4D
 *   1: 55 4C 41 54 45 44 46
 *   2: 4F 52 44 45 44 47 45
 *
 * where "014" is the total byte count in hex and "0:", "1:", ... are frame indexes.
 */

/** Responses that mean "the adapter or the car could not answer". */
export const ELM_ERROR_PATTERNS: { re: RegExp; code: ElmErrorCode }[] = [
  { re: /^NO DATA$/, code: "NO_DATA" },
  { re: /^UNABLE TO CONNECT$/, code: "UNABLE_TO_CONNECT" },
  { re: /^CAN ERROR$/, code: "CAN_ERROR" },
  { re: /^BUS (INIT: ?\.*\s*)?ERROR$/, code: "BUS_ERROR" },
  { re: /^BUS BUSY$/, code: "BUS_BUSY" },
  { re: /^FB ERROR$/, code: "BUS_ERROR" },
  { re: /^DATA ERROR>?$/, code: "DATA_ERROR" },
  { re: /^<?RX ERROR$/, code: "DATA_ERROR" },
  { re: /^BUFFER FULL$/, code: "BUFFER_FULL" },
  { re: /^STOPPED$/, code: "STOPPED" },
  { re: /^ERR\d+$/, code: "ADAPTER_ERROR" },
  { re: /^LV RESET$/, code: "ADAPTER_ERROR" },
  { re: /^ACT ALERT$/, code: "ADAPTER_ERROR" },
  { re: /^\?$/, code: "UNKNOWN_COMMAND" },
];

export type ElmErrorCode =
  | "NO_DATA"
  | "UNABLE_TO_CONNECT"
  | "CAN_ERROR"
  | "BUS_ERROR"
  | "BUS_BUSY"
  | "DATA_ERROR"
  | "BUFFER_FULL"
  | "STOPPED"
  | "ADAPTER_ERROR"
  | "UNKNOWN_COMMAND"
  | "TIMEOUT";

/**
 * Strip the prompt, echo, blank lines and progress chatter from a raw ELM327
 * answer. Returns the remaining lines joined with "\n".
 */
export function cleanElmResponse(raw: string, sentCommand?: string): string {
  const echo = sentCommand?.replace(/\s+/g, "").toUpperCase();
  return raw
    .replace(/>/g, "")
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .filter((l) => !/^SEARCHING\.*$/i.test(l))
    .filter((l) => !/^BUS INIT:?\s*\.*\s*(OK)?$/i.test(l))
    .filter((l) => !(echo && l.replace(/\s+/g, "").toUpperCase() === echo))
    .join("\n");
}

/** If the response is an ELM327 error message, return which one. */
export function detectElmError(cleaned: string): ElmErrorCode | null {
  const lines = cleaned.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return "NO_DATA";
  // Only call it an error when no line carries data.
  const dataLines = lines.filter((l) => !ELM_ERROR_PATTERNS.some((p) => p.re.test(l.toUpperCase())));
  if (dataLines.length > 0) return null;
  const first = lines[0].toUpperCase();
  return ELM_ERROR_PATTERNS.find((p) => p.re.test(first))?.code ?? null;
}

function hexToBytes(hex: string): number[] | null {
  const h = hex.replace(/\s+/g, "");
  if (h.length === 0 || h.length % 2 !== 0 || !/^[0-9A-Fa-f]+$/.test(h)) return null;
  const out: number[] = [];
  for (let i = 0; i < h.length; i += 2) out.push(parseInt(h.slice(i, i + 2), 16));
  return out;
}

/**
 * Parse a cleaned response (headers off) into one byte array per ECU message.
 * Multi-frame answers are reassembled and trimmed to their declared length.
 * Error lines and anything that isn't hex are ignored.
 *
 * Limitation: with headers off, two ECUs sending multi-frame answers at the
 * same time cannot be told apart. That is rare for the requests we make.
 */
export function parseObdResponse(text: string): number[][] {
  const messages: number[][] = [];
  let multi: { expected: number; bytes: number[] } | null = null;

  const flushMulti = () => {
    if (multi) {
      messages.push(multi.bytes.slice(0, multi.expected));
      multi = null;
    }
  };

  for (const rawLine of text.split(/[\r\n]+/)) {
    const line = rawLine.trim().toUpperCase();
    if (!line) continue;
    const compact = line.replace(/\s+/g, "");

    // Byte-count line that starts a multi-frame answer, e.g. "014".
    if (/^[0-9A-F]{3}$/.test(compact)) {
      flushMulti();
      multi = { expected: parseInt(compact, 16), bytes: [] };
      continue;
    }

    // Frame line, e.g. "0: 49 02 01 ..." or "0:490201...".
    const frame = /^([0-9A-F]):(.*)$/.exec(compact);
    if (frame) {
      const bytes = hexToBytes(frame[2]);
      if (!bytes) continue;
      if (!multi) multi = { expected: Number.POSITIVE_INFINITY, bytes: [] };
      multi.bytes.push(...bytes);
      continue;
    }

    const bytes = hexToBytes(compact);
    if (bytes) {
      flushMulti();
      messages.push(bytes);
    }
  }
  flushMulti();
  return messages;
}

/**
 * Keep only the messages that answer the given request (positive reply to the
 * same mode, and the same PID when one was asked for).
 * Example: request "010C" keeps messages starting 41 0C.
 */
export function messagesForRequest(messages: number[][], request: string): number[][] {
  const req = request.replace(/\s+/g, "").toUpperCase();
  const mode = parseInt(req.slice(0, 2), 16);
  const pid = req.length >= 4 ? parseInt(req.slice(2, 4), 16) : null;
  const usesPid = pid !== null && (mode === 0x01 || mode === 0x02 || mode === 0x09);
  return messages.filter((m) => m[0] === mode + 0x40 && (!usesPid || m[1] === pid));
}
