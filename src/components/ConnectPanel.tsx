import { useEffect, useState } from "react";
import { isWebBluetoothAvailable } from "../obd/ble";
import { useObd } from "../obd/ObdProvider";
import { SCENARIOS, type ScenarioId } from "../sim/scenarios";

export function ConnectPanel() {
  const { snapshot, sim, connection, connectBluetooth, connectSimulator, disconnect } = useObd();
  const [bleOk, setBleOk] = useState<boolean | null>(null);
  const [scenario, setScenario] = useState<ScenarioId>("healthy");
  const busy = snapshot.state === "connecting";
  const connected = snapshot.state === "connected";

  useEffect(() => {
    isWebBluetoothAvailable().then(setBleOk);
  }, []);

  const changeScenario = (id: ScenarioId) => {
    setScenario(id);
    // Switching while connected to the simulator changes the fake car on the fly.
    if (sim && connected) {
      sim.setScenario(id);
      void connection?.probeCar();
    }
  };

  return (
    <section className="card connect">
      <div className="row">
        {!connected ? (
          <>
            <button className="primary" disabled={busy || bleOk === false} onClick={connectBluetooth}>
              Connect to car (Bluetooth)
            </button>
            <button disabled={busy} onClick={() => connectSimulator(scenario)}>
              Use simulator
            </button>
          </>
        ) : (
          <button onClick={disconnect}>Disconnect</button>
        )}
        <label className="scenario">
          <span>Simulator scenario</span>
          <select value={scenario} onChange={(e) => changeScenario(e.target.value as ScenarioId)} disabled={connected && !sim}>
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {bleOk === false && (
        <p className="note">
          This browser can't use Bluetooth. Use Chrome on an Android phone or a laptop, opened over https. iPhones and Safari aren't
          supported. The simulator works everywhere.
        </p>
      )}
      {snapshot.message && <p className={snapshot.state === "error" ? "note error" : "note"} role="status">{snapshot.message}</p>}
      {connected && snapshot.info && !snapshot.info.carResponding && (
        <button onClick={() => connection?.probeCar()}>Try again</button>
      )}
      {sim && connected && <p className="note">{SCENARIOS.find((s) => s.id === scenario)?.description}</p>}
    </section>
  );
}
