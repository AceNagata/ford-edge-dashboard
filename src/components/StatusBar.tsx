import { useEffect, useState } from "react";
import { useObd } from "../obd/ObdProvider";

/** Adapter, protocol, VIN, battery and check engine light at a glance. */
export function StatusBar() {
  const { snapshot, connection } = useObd();
  const [vin, setVin] = useState<string | null>(null);
  const [volts, setVolts] = useState<number | null>(null);
  const [mil, setMil] = useState<{ milOn: boolean; storedCodes: number } | null>(null);
  const responding = snapshot.info?.carResponding;

  useEffect(() => {
    if (!connection || !responding) return;
    let alive = true;
    connection.readVin().then((v) => alive && setVin(v));
    const refresh = () => {
      connection.readBatteryVoltage().then((v) => alive && setVolts(v));
      connection.readMonitorStatus().then((m) => alive && setMil(m));
    };
    refresh();
    const id = setInterval(refresh, 10000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [connection, responding]);

  const info = snapshot.info;
  return (
    <section className="status">
      <Item label="Adapter" value={`${info?.adapterName ?? "?"}${info?.elmVersion ? ` · ${info.elmVersion}` : ""}`} />
      <Item label="Protocol" value={info?.protocol ?? "—"} />
      <Item label="VIN" value={vin ?? "—"} />
      <Item label="Battery" value={volts != null ? `${volts.toFixed(1)} V` : "—"} />
      <Item
        label="Check engine"
        value={mil ? (mil.milOn ? `ON · ${mil.storedCodes} code${mil.storedCodes === 1 ? "" : "s"}` : `Off · ${mil.storedCodes} codes`) : "—"}
        tone={mil?.milOn ? "bad" : mil ? "good" : undefined}
      />
    </section>
  );
}

function Item({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className={`item ${tone ?? ""}`}>
      <span className="label">{label}</span>
      <span className="value">{value}</span>
    </div>
  );
}
