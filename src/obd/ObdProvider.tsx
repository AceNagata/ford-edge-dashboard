import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BleTransport } from "./ble";
import { ObdConnection, describeError, type ConnectionSnapshot } from "./connection";
import { LiveDataSource } from "./live";
import type { ElmLogEntry } from "./elm327";
import { SimulatedElm327 } from "../sim/elm-sim";
import type { ScenarioId } from "../sim/scenarios";

export interface ObdContextValue {
  /** Current connection, or null before the first connect. */
  connection: ObdConnection | null;
  /** Live data poller for the current connection. */
  live: LiveDataSource | null;
  /** The simulator, when connected to it (to switch scenarios). */
  sim: SimulatedElm327 | null;
  snapshot: ConnectionSnapshot;
  log: ElmLogEntry[];
  connectBluetooth: () => Promise<void>;
  connectSimulator: (scenario: ScenarioId) => Promise<void>;
  disconnect: () => Promise<void>;
}

const idle: ConnectionSnapshot = { state: "disconnected", info: null, message: null };
const ObdContext = createContext<ObdContextValue | null>(null);

const LOG_LIMIT = 300;

export function ObdProvider({ children }: { children: ReactNode }) {
  const [connection, setConnection] = useState<ObdConnection | null>(null);
  const [live, setLive] = useState<LiveDataSource | null>(null);
  const [sim, setSim] = useState<SimulatedElm327 | null>(null);
  const [snapshot, setSnapshot] = useState<ConnectionSnapshot>(idle);
  const [log, setLog] = useState<ElmLogEntry[]>([]);
  const unsubs = useRef<(() => void)[]>([]);
  const lastDevice = useRef<BluetoothDevice | null>(null);
  const logBuffer = useRef<ElmLogEntry[]>([]);

  // Adapter traffic is chatty (10+ lines a second), so flush it to React twice a second.
  useEffect(() => {
    const id = setInterval(() => {
      if (logBuffer.current.length === 0) return;
      const batch = logBuffer.current;
      logBuffer.current = [];
      setLog((l) => [...l, ...batch].slice(-LOG_LIMIT));
    }, 500);
    return () => clearInterval(id);
  }, []);

  const teardown = useCallback(async () => {
    unsubs.current.forEach((u) => u());
    unsubs.current = [];
    await live?.stop();
    await connection?.disconnect();
  }, [connection, live]);

  const start = useCallback(
    async (transport: BleTransport | SimulatedElm327) => {
      await teardown();
      const conn = new ObdConnection(transport);
      const source = new LiveDataSource(conn);
      unsubs.current.push(
        conn.subscribe((snap) => {
          setSnapshot(snap);
          // Poll live data whenever the car answers: on connect, and again after
          // "Try again" once the key is turned on. Stop when the link drops.
          if (snap.state === "connected" && snap.info?.carResponding) source.start();
          else if (snap.state !== "connected") void source.stop();
        }),
      );
      unsubs.current.push(conn.onLog((e) => logBuffer.current.push(e)));
      setConnection(conn);
      setLive(source);
      setSim(transport instanceof SimulatedElm327 ? transport : null);
      try {
        await conn.connect();
      } catch {
        /* snapshot already carries the friendly message */
      }
    },
    [teardown],
  );

  const connectBluetooth = useCallback(async () => {
    try {
      // Reuse the last picked adapter so a reconnect doesn't show the picker again.
      const t = new BleTransport(lastDevice.current ?? undefined);
      await start(t);
      if (t.device) lastDevice.current = t.device;
    } catch (err) {
      setSnapshot({ state: "error", info: null, message: describeError(err) });
    }
  }, [start]);

  const connectSimulator = useCallback((scenario: ScenarioId) => start(new SimulatedElm327({ scenario })), [start]);

  const disconnect = useCallback(async () => {
    await teardown();
    setSnapshot(idle);
  }, [teardown]);

  useEffect(() => () => unsubs.current.forEach((u) => u()), []);

  const value = useMemo(
    () => ({ connection, live, sim, snapshot, log, connectBluetooth, connectSimulator, disconnect }),
    [connection, live, sim, snapshot, log, connectBluetooth, connectSimulator, disconnect],
  );
  return <ObdContext.Provider value={value}>{children}</ObdContext.Provider>;
}

export function useObd(): ObdContextValue {
  const v = useContext(ObdContext);
  if (!v) throw new Error("useObd must be used inside <ObdProvider>");
  return v;
}
