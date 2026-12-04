import type { ConnectionSnapshot } from "../obd/connection";

export type StatusTone = "idle" | "busy" | "good" | "warn" | "bad";

export interface ConnectionStatus {
  tone: StatusTone;
  /** Two or three words for chips and headers. */
  label: string;
}

/** One wording for the connection state, used by every header and chip in the app. */
export function connectionStatus(snapshot: ConnectionSnapshot, simulated: boolean): ConnectionStatus {
  switch (snapshot.state) {
    case "connecting":
      return { tone: "busy", label: "Connecting…" };
    case "connected":
      if (!snapshot.info?.carResponding) return { tone: "warn", label: "Car not answering" };
      return { tone: "good", label: simulated ? "Simulator" : "Car connected" };
    case "error":
      return { tone: "bad", label: /lost/i.test(snapshot.message ?? "") ? "Connection lost" : "Couldn't connect" };
    default:
      return { tone: "idle", label: "Not connected" };
  }
}
