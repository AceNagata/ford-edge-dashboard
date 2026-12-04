import { useEffect, useState } from "react";
import { useObd } from "../obd/ObdProvider";
import type { LiveSample } from "../obd/live";
import { PID_BY_ID, toDisplayUnits, type UnitSystem } from "../obd/pids";

/**
 * Plain list of live readings. A placeholder until the gauge dashboard
 * (src/dashboard/) lands, and handy for checking raw values.
 */
export function LiveTable() {
  const { live, snapshot } = useObd();
  const [samples, setSamples] = useState<Record<string, LiveSample>>({});
  const [units, setUnits] = useState<UnitSystem>("us");

  useEffect(() => {
    setSamples({});
    if (!live) return;
    let pending: Record<string, LiveSample> = {};
    const unsub = live.subscribe((s) => {
      pending[s.pid] = s;
    });
    // Batch UI updates to 4 per second.
    const id = setInterval(() => {
      if (Object.keys(pending).length === 0) return;
      const batch = pending;
      pending = {};
      setSamples((prev) => ({ ...prev, ...batch }));
    }, 250);
    return () => {
      unsub();
      clearInterval(id);
    };
  }, [live]);

  if (snapshot.state !== "connected") {
    return <section className="card muted">Connect to the car or the simulator to see live data.</section>;
  }

  const rows = Object.values(samples).sort((a, b) => a.pid.localeCompare(b.pid));
  return (
    <section className="card">
      <div className="row spread">
        <h2>Live readings</h2>
        <button className="small" onClick={() => setUnits(units === "us" ? "metric" : "us")}>
          {units === "us" ? "Show metric" : "Show US units"}
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="muted">Waiting for data…</p>
      ) : (
        <table className="live">
          <tbody>
            {rows.map((s) => {
              const def = PID_BY_ID[s.pid];
              const d = toDisplayUnits(s.value, s.unit, units);
              const digits = Math.abs(d.value) >= 100 || d.unit === "rpm" ? 0 : 1;
              return (
                <tr key={s.pid}>
                  <td>{def?.name ?? s.pid}</td>
                  <td className="num">{d.value.toFixed(digits)}</td>
                  <td className="unit">{d.unit}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
