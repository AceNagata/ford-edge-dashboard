import { describe, expect, it } from "vitest";
import { connectionStatus } from "../src/components/connectionStatus";

const info = (carResponding: boolean) => ({ adapterName: "x", elmVersion: null, protocol: null, carResponding });

describe("connectionStatus", () => {
  it("names every state the same way everywhere", () => {
    expect(connectionStatus({ state: "disconnected", info: null, message: null }, false)).toEqual({ tone: "idle", label: "Not connected" });
    expect(connectionStatus({ state: "connecting", info: null, message: "…" }, false).tone).toBe("busy");
    expect(connectionStatus({ state: "connected", info: info(true), message: null }, false).label).toBe("Car connected");
    expect(connectionStatus({ state: "connected", info: info(true), message: null }, true).label).toBe("Simulator");
    expect(connectionStatus({ state: "connected", info: info(false), message: "turn key" }, false)).toEqual({ tone: "warn", label: "Car not answering" });
    expect(connectionStatus({ state: "error", info: null, message: "Lost the connection to the adapter." }, false).label).toBe("Connection lost");
    expect(connectionStatus({ state: "error", info: null, message: "No adapter was picked." }, false).label).toBe("Couldn't connect");
  });
});
