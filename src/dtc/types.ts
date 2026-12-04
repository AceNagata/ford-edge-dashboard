/** A diagnostic trouble code as read from the car, e.g. "P0301". */
export type DtcKind = 'stored' | 'pending' | 'permanent';

export interface Dtc {
  code: string;
  kind: DtcKind;
  /** Which ECU answered (CAN header like "7E8"), when headers are on. */
  ecu?: string;
}

/**
 * How sure we are about an explanation.
 * - standard: the official SAE J2012 meaning of the code; same on every car.
 * - likely: a cause widely reported for this engine/vehicle, not confirmed by a Ford manual here.
 * - guess: a reasonable first guess; check before buying parts.
 */
export type Confidence = 'standard' | 'likely' | 'guess';

export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export interface Cause {
  text: string;
  confidence: Confidence;
}

export interface DtcInfo {
  code: string;
  /** Short official-style name. */
  title: string;
  /** What it means, in plain English. */
  plain: string;
  severity: Severity;
  /** Can you keep driving? One sentence. */
  driving: string;
  /** Most likely causes first. */
  causes: Cause[];
  /** Cheap things to check before spending money. */
  checks?: string[];
  /** Notes specific to the 2009 Edge 3.5L / 6F50. */
  edgeNote?: Cause;
  /** True when this entry was built from the generic code structure, not the database. */
  generic?: boolean;
}

export interface FreezeFrameValue {
  pid: number;
  name: string;
  value: number | string;
  unit: string;
}

export interface FreezeFrame {
  /** The code that caused this snapshot, if reported. */
  triggerCode?: string;
  values: FreezeFrameValue[];
}

/** Sends one OBD command to the adapter (e.g. "03") and resolves with the raw ELM327 text. */
export type SendCommand = (command: string) => Promise<string>;
