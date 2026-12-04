import type { Transport } from "./transport";
import { cleanElmResponse, detectElmError, type ElmErrorCode } from "./parse";

export class ElmError extends Error {
  constructor(
    public readonly code: ElmErrorCode,
    public readonly command: string,
    public readonly response = "",
  ) {
    super(`${command}: ${code}${response ? ` (${response.replace(/\n/g, " | ")})` : ""}`);
    this.name = "ElmError";
  }
}

export interface ElmLogEntry {
  t: number;
  dir: "tx" | "rx" | "info";
  text: string;
}

interface Pending {
  command: string;
  timeoutMs: number;
  resolve: (text: string) => void;
  reject: (err: Error) => void;
}

/**
 * Talks to an ELM327 over any Transport. Commands are queued and sent one at a
 * time, because the ELM327 can only handle one request at a time: a new command
 * sent while one is running interrupts it ("STOPPED").
 */
export class Elm327 {
  private buffer = "";
  private queue: Pending[] = [];
  private current: (Pending & { timer: ReturnType<typeof setTimeout> }) | null = null;
  private logListeners = new Set<(e: ElmLogEntry) => void>();

  constructor(private readonly transport: Transport) {
    transport.onData((chunk) => this.handleData(chunk));
    transport.onClose(() => this.failAll(new Error("Connection to the adapter was lost")));
  }

  onLog(listener: (e: ElmLogEntry) => void): () => void {
    this.logListeners.add(listener);
    return () => this.logListeners.delete(listener);
  }

  log(dir: ElmLogEntry["dir"], text: string) {
    const e = { t: Date.now(), dir, text };
    this.logListeners.forEach((l) => l(e));
  }

  /**
   * Send a command and resolve with the cleaned text (echo, prompt and
   * "SEARCHING..." removed). Adapter error text like "NO DATA" is returned as is;
   * use `sendChecked` to turn it into an exception.
   */
  send(command: string, timeoutMs = 4000): Promise<string> {
    return new Promise((resolve, reject) => {
      this.queue.push({ command: command.trim(), timeoutMs, resolve, reject });
      this.pump();
    });
  }

  /** Like `send`, but throws ElmError when the adapter answers with an error. */
  async sendChecked(command: string, timeoutMs?: number): Promise<string> {
    const text = await this.send(command, timeoutMs);
    const err = detectElmError(text);
    if (err) throw new ElmError(err, command, text);
    return text;
  }

  get busy() {
    return this.current !== null || this.queue.length > 0;
  }

  /** Reject everything that is waiting (used when disconnecting). */
  failAll(err: Error) {
    if (this.current) {
      clearTimeout(this.current.timer);
      this.current.reject(err);
      this.current = null;
    }
    for (const p of this.queue.splice(0)) p.reject(err);
    this.buffer = "";
  }

  private pump() {
    if (this.current || this.queue.length === 0) return;
    const next = this.queue.shift()!;
    const timer = setTimeout(() => {
      if (this.current?.timer !== timer) return;
      const partial = this.buffer;
      this.current = null;
      this.buffer = "";
      this.log("info", `timeout waiting for ${next.command}`);
      next.reject(new ElmError("TIMEOUT", next.command, cleanElmResponse(partial, next.command)));
      this.pump();
    }, next.timeoutMs);
    this.current = { ...next, timer };
    this.buffer = "";
    this.log("tx", next.command);
    this.transport.write(next.command + "\r").catch((err) => {
      if (this.current?.timer === timer) {
        clearTimeout(timer);
        this.current = null;
        next.reject(err instanceof Error ? err : new Error(String(err)));
        this.pump();
      }
    });
  }

  private handleData(chunk: string) {
    this.buffer += chunk;
    const promptAt = this.buffer.indexOf(">");
    if (promptAt === -1) return;
    const raw = this.buffer.slice(0, promptAt);
    this.buffer = this.buffer.slice(promptAt + 1);
    const cur = this.current;
    if (!cur) return; // unsolicited prompt, ignore
    clearTimeout(cur.timer);
    this.current = null;
    const cleaned = cleanElmResponse(raw, cur.command);
    this.log("rx", cleaned || "(empty)");
    cur.resolve(cleaned);
    this.pump();
  }
}
