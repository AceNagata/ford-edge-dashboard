/**
 * A byte pipe to an ELM327-style adapter. The real Bluetooth LE adapter and the
 * simulator both implement this, so everything above it is shared.
 */
export interface Transport {
  /** Human readable name, e.g. the Bluetooth device name or "Simulator". */
  readonly name: string;
  open(): Promise<void>;
  close(): Promise<void>;
  /** Send text to the adapter (the caller adds the trailing "\r"). */
  write(text: string): Promise<void>;
  /** Register a handler for text coming back from the adapter. */
  onData(handler: (chunk: string) => void): void;
  /** Register a handler for the link dropping (adapter unplugged, out of range). */
  onClose(handler: () => void): void;
}
