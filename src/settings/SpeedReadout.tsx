import { speedIn, speedMax, speedUnit, type GaugeStyle, type Units } from "./settings";

/** Speed shown in the chosen gauge style: big digits, a dial, or a bar. */
export function SpeedReadout({ kmh, units, style }: { kmh: number | undefined; units: Units; style: GaugeStyle }) {
  const v = kmh == null ? null : speedIn(kmh, units);
  const max = speedMax(units);
  const frac = v == null ? 0 : Math.max(0, Math.min(1, v / max));
  const text = v == null ? "—" : String(Math.round(v));
  const unit = speedUnit(units);

  if (style === "dial") {
    // 240° sweep, open at the bottom.
    const r = 52;
    const len = (240 / 360) * 2 * Math.PI * r;
    return (
      <div className="speed speed-dial" aria-label={`Speed ${text} ${unit}`}>
        <svg viewBox="0 0 120 120" aria-hidden>
          <circle className="speed-track" cx="60" cy="60" r={r} strokeDasharray={`${len} 999`} transform="rotate(150 60 60)" />
          <circle className="speed-fill" cx="60" cy="60" r={r} strokeDasharray={`${len * frac} 999`} transform="rotate(150 60 60)" />
        </svg>
        <div className="speed-dial-text">
          <div className={v == null ? "hu-big empty" : "hu-big"}>{text}</div>
          <div className="hu-label">{unit}</div>
        </div>
      </div>
    );
  }
  return (
    <div className={`speed speed-is-${style}`} aria-label={`Speed ${text} ${unit}`}>
      <div className={v == null ? "hu-big empty" : "hu-big"}>{text}</div>
      <div className="hu-label">{unit}</div>
      {style === "bar" && (
        <div className="speed-bar" aria-hidden>
          <div style={{ width: `${frac * 100}%` }} />
        </div>
      )}
    </div>
  );
}
