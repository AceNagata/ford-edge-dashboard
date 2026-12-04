import { decodeDtcResponse, parseFrames } from './decode';
import { readFreezeFrame } from './freezeFrame';
import type { Dtc, FreezeFrame, SendCommand } from './types';

export interface DtcReport {
  stored: Dtc[];
  pending: Dtc[];
  permanent: Dtc[];
  freezeFrame?: FreezeFrame;
  readAt: Date;
}

/** Everything the trouble-code screen needs, built on a single sendCommand function. */
export class DtcService {
  constructor(private readonly send: SendCommand) {}

  readStored(): Promise<Dtc[]> { return this.read('03', 'stored'); }
  readPending(): Promise<Dtc[]> { return this.read('07', 'pending'); }
  /** Mode 0A. Most 2009 cars predate permanent codes and answer NO DATA, which reads as an empty list. */
  readPermanent(): Promise<Dtc[]> { return this.read('0A', 'permanent').catch(() => []); }
  readFreezeFrame(): Promise<FreezeFrame | undefined> { return readFreezeFrame(this.send); }

  async readAll(): Promise<DtcReport> {
    // Sequential on purpose: ELM327 adapters handle one command at a time.
    const stored = await this.readStored();
    const pending = await this.readPending();
    const permanent = await this.readPermanent();
    const freezeFrame = await this.readFreezeFrame().catch(() => undefined);
    return { stored, pending, permanent, freezeFrame, readAt: new Date() };
  }

  /**
   * Mode 04: clears stored and pending codes, freeze frame, and resets the emissions readiness monitors.
   * The engine should be OFF with the key ON (many cars refuse with the engine running).
   * Returns true when the car acknowledged (response 44).
   */
  async clear(): Promise<boolean> {
    const raw = await this.send('04');
    return parseFrames(raw, 0x04).length > 0;
  }

  private async read(cmd: string, kind: Dtc['kind']): Promise<Dtc[]> {
    return decodeDtcResponse(await this.send(cmd), kind);
  }
}
