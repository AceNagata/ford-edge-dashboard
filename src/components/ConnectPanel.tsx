import { useEffect, useState } from "react";
import { isWebBluetoothAvailable } from "../obd/ble";
import { useObd } from "../obd/ObdProvider";
import { SCENARIOS, type ScenarioId } from "../sim/scenarios";
import { connectionStatus } from "./connectionStatus";
import { Icon } from "./Icon";

const SEEN_KEY = "conn.seen";
const SCENARIO_KEY = "sim.scenario";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* storage blocked */
  }
}

/**
 * Connection card. First visit: a short how-to-connect guide. After that: a
 * compact strip with the state, the adapter, and what to do next.
 */
export function ConnectPanel() {
  const { snapshot, sim, connection, connectBluetooth, connectSimulator, disconnect } = useObd();
  const [bleOk, setBleOk] = useState<boolean | null>(null);
  const [scenario, setScenario] = useState<ScenarioId>(() => (SCENARIOS.some((s) => s.id === read(SCENARIO_KEY)) ? (read(SCENARIO_KEY) as ScenarioId) : "healthy"));
  const [seen, setSeen] = useState(() => read(SEEN_KEY) === "1");
  const [retrying, setRetrying] = useState(false);
  const busy = snapshot.state === "connecting";
  const connected = snapshot.state === "connected";
  const responding = !!snapshot.info?.carResponding;
  const status = connectionStatus(snapshot, !!sim);

  useEffect(() => {
    isWebBluetoothAvailable().then(setBleOk);
  }, []);

  useEffect(() => {
    if (connected && !seen) {
      write(SEEN_KEY, "1");
      setSeen(true);
    }
  }, [connected, seen]);

  const changeScenario = (id: ScenarioId) => {
    setScenario(id);
    write(SCENARIO_KEY, id);
    // Switching while connected to the simulator changes the fake car on the fly.
    if (sim && connected) {
      sim.setScenario(id);
      void connection?.probeCar();
    }
  };

  const retry = async () => {
    setRetrying(true);
    try {
      await connection?.probeCar();
    } catch {
      /* the snapshot carries the message */
    } finally {
      setRetrying(false);
    }
  };

  const scenarioPicker = (
    <label className="field">
      <span className="field-label">Simulator scenario</span>
      <select value={scenario} onChange={(e) => changeScenario(e.target.value as ScenarioId)} disabled={busy}>
        {SCENARIOS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );

  // ------------------------------------------------------------ connected / connecting
  if (connected || busy) {
    return (
      <section className={`card connect connect-live tone-${status.tone}`} aria-live="polite">
        <div className="connect-head">
          <span className={`status-dot tone-${status.tone}`} aria-hidden />
          <div className="connect-title">
            <strong>{status.label}</strong>
            <span className="muted">{busy ? snapshot.message : sim ? "Fake 2009 Edge" : [snapshot.info?.adapterName, snapshot.info?.elmVersion].filter(Boolean).join(" · ")}</span>
          </div>
          <button className="btn" onClick={disconnect}>
            {busy ? "Cancel" : "Disconnect"}
          </button>
        </div>
        {busy && <div className="progress" aria-hidden><span /></div>}

        {connected && !responding && (
          <div className="callout warn" role="status">
            <Icon name="key" />
            <div>
              <p>{snapshot.message ?? "The adapter is on, but the car isn't answering."}</p>
              <button className="btn primary" onClick={retry} disabled={retrying}>
                {retrying ? "Checking…" : "Try again"}
              </button>
            </div>
          </div>
        )}

        {sim && connected && (
          <div className="connect-sim">
            {scenarioPicker}
            <p className="note">{SCENARIOS.find((s) => s.id === scenario)?.description}</p>
          </div>
        )}
      </section>
    );
  }

  // ------------------------------------------------------------ not connected
  const bleBlocked = bleOk === false;
  return (
    <section className="card connect">
      {snapshot.state === "error" && snapshot.message && (
        <div className="callout bad" role="alert">
          <Icon name="alert" />
          <p>{snapshot.message}</p>
        </div>
      )}

      {!seen ? (
        <>
          <h2>Connect to the Edge</h2>
          <ol className="steps">
            <li>Plug the Bluetooth LE OBD-II adapter into the diagnostic port under the dash on the driver's side.</li>
            <li>Turn the key to ON. The engine can be off or running.</li>
            <li>Tap Connect and pick the adapter from the list Chrome shows.</li>
          </ol>
        </>
      ) : (
        <div className="connect-head">
          <span className={`status-dot tone-${status.tone}`} aria-hidden />
          <div className="connect-title">
            <strong>{status.label}</strong>
            <span className="muted">Plug in the adapter and turn the key to ON.</span>
          </div>
        </div>
      )}

      <div className="connect-actions">
        <button className="btn primary" disabled={bleBlocked} onClick={connectBluetooth}>
          <Icon name="bluetooth" size={20} />
          Connect to the car
        </button>
        <button className="btn" onClick={() => connectSimulator(scenario)}>
          <Icon name="play" size={18} />
          Try the simulator
        </button>
      </div>

      {bleBlocked && (
        <p className="note">
          This browser can't use Bluetooth. Open the app in Chrome on an Android phone or a laptop, over https. iPhones and Safari can't reach the adapter. The
          simulator works everywhere.
        </p>
      )}

      <details className="connect-more">
        <summary>Simulator scenario and adapter tips</summary>
        {scenarioPicker}
        <ul className="tips">
          <li>Adapters must say Bluetooth LE or 4.0. Classic adapters that pair with a PIN like 1234 can't be reached from a browser.</li>
          <li>For the climate screen controls you need an OBDLink MX+, EX or CX; basic ELM327 adapters only read the engine.</li>
          <li>If the list is empty, unplug the adapter for 5 seconds and plug it back in.</li>
        </ul>
      </details>
    </section>
  );
}
