import { useEffect, useState } from "react";
import { useObd } from "../obd/ObdProvider";

/** Adapter, protocol, VIN, battery and check engine light at a glance. */
export function StatusBar({ onOpenCodes }: { onOpenCodes?: () => void }) {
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
  if (!responding) return null;
  const milText = mil ? (mil.milOn ? "On" : "Off") : "—";
  const codesText = mil ? `${mil.storedCodes} stored code${mil.storedCodes === 1 ? "" : "s"}` : "Checking…";
  return (
    <section className="status" aria-label="Vehicle status">
      <Item label="Check engine light" value={milText} sub={codesText} tone={mil?.milOn ? "bad" : mil ? "good" : undefined} onClick={onOpenCodes} />
      <Item label="Battery" value={volts != null ? `${volts.toFixed(1)} V` : "—"} sub={volts == null ? "" : volts >= 13.2 ? "Charging" : volts >= 12.2 ? "Engine off or idle" : "Low"} tone={volts != null && volts < 12 ? "bad" : undefined} />
      <Item label="VIN" value={vin ?? "—"} mono />
      <Item label="Car network" value={shortProtocol(info?.protocol)} sub={info?.protocol ?? ""} />
    </section>
  );
}

function Item({ label, value, sub, tone, mono, onClick }: { label: string; value: string; sub?: string; tone?: "good" | "bad"; mono?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <span className="label">{label}</span>
      <span className={mono ? "value mono" : "value"}>{value}</span>
      {sub ? <span className="sub">{sub}</span> : null}
    </>
  );
  const cls = `item ${tone ?? ""}`;
  return onClick ? (
    <button type="button" className={`${cls} item-link`} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** "ISO 15765-4 (CAN 11/500)" -> "CAN 11/500". */
export function shortProtocol(p: string | null | undefined): string {
  if (!p) return "—";
  return /\(([^)]+)\)/.exec(p)?.[1] ?? p;
}
