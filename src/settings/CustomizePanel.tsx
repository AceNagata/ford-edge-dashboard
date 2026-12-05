import { lazy, Suspense, type ReactNode } from "react";
import "./customize.css";
import { Icon } from "../components/Icon";
import { useSettings } from "./SettingsProvider";
import { ACCENTS, CAMERA_VIEWS, PAINTS, type Settings } from "./settings";
import { SpeedReadout } from "./SpeedReadout";
import { UNKNOWN_BODY } from "../headunit/body";

const CarScene = lazy(() => import("../headunit/CarScene").then((m) => ({ default: m.CarScene })));

/** Every look-and-feel option, with a live preview of the car. Saved automatically. */
export function CustomizePanel({ compact = false }: { compact?: boolean }) {
  const { settings: s, theme, update, reset } = useSettings();
  return (
    <div className={compact ? "cz cz-compact" : "cz"}>
      <div className="cz-preview">
        <Suspense fallback={null}>
          <CarScene speed={25} body={UNKNOWN_BODY} paint={s.paint} camera={s.camera} autoRotate={s.autoRotate} showRoad={s.showRoad} quality={s.quality} theme={theme} touchAction="pan-y" />
        </Suspense>
        <div className="cz-preview-speed">
          <SpeedReadout kmh={80} units={s.units} style={s.gauge} />
        </div>
      </div>

      <div className="cz-groups">
        <Group title="Look">
          <Field label="Mode">
            <Seg value={s.theme} onChange={(theme) => update({ theme })} options={[["auto", "Auto"], ["light", "Light"], ["dark", "Dark"], ["night", "Night"]]} />
          </Field>
          <Field label="Accent">
            <Swatches value={s.accent} options={ACCENTS} onChange={(accent) => update({ accent })} />
          </Field>
        </Group>

        <Group title="Car">
          <Field label="Paint">
            <Swatches value={s.paint} options={PAINTS} onChange={(paint) => update({ paint })} />
          </Field>
          <Field label="Camera">
            <Seg value={s.camera} onChange={(camera) => update({ camera })} options={CAMERA_VIEWS.map((v) => [v.id, v.label])} />
          </Field>
          <Toggle label="Slowly turn the car" on={s.autoRotate} onChange={(autoRotate) => update({ autoRotate })} />
          <Toggle label="Show the road" on={s.showRoad} onChange={(showRoad) => update({ showRoad })} />
          <p className="cz-hint">Drag the car to turn it. Pinch or scroll to zoom.</p>
        </Group>

        <Group title="Gauges">
          <Field label="Speed style">
            <Seg value={s.gauge} onChange={(gauge) => update({ gauge })} options={[["digital", "Digits"], ["dial", "Dial"], ["bar", "Bar"]]} />
          </Field>
          <Field label="Units">
            <Seg value={s.units} onChange={(units) => update({ units })} options={[["us", "mph · °F"], ["metric", "km/h · °C"]]} />
          </Field>
        </Group>

        <Group title="Layout">
          <Field label="In-dash screen shape">
            <Seg value={s.screenShape} onChange={(screenShape) => update({ screenShape })} options={[["auto", "Auto"], ["landscape", "Wide"], ["portrait", "Tall"]]} />
          </Field>
          <Field label="Tall screen layout">
            <Seg value={s.portraitLayout} onChange={(portraitLayout) => update({ portraitLayout })} options={[["phone-feed", "Phone + cards"], ["feed", "Card feed"], ["phone-top", "Phone on top"], ["car-top", "Car on top"]]} />
          </Field>
          <p className="cz-hint">Auto uses the tall layout when the screen is taller than it is wide, like a vertical head unit or a phone held upright.</p>
          <Field label="Wide screen: car on the">
            <Seg value={s.carSide} onChange={(carSide) => update({ carSide })} options={[["left", "Left"], ["right", "Right"]]} />
          </Field>
          <Field label="Wide screen: car size">
            <Seg value={s.carSize} onChange={(carSize) => update({ carSize })} options={[["balanced", "Balanced"], ["large", "Large"]]} />
          </Field>
          <Toggle label="Phone layout: show the 3D car" on={s.showCarOnPhone} onChange={(showCarOnPhone) => update({ showCarOnPhone })} />
        </Group>

        <Group title="Performance">
          <Field label="3D quality">
            <Seg value={s.quality} onChange={(quality) => update({ quality })} options={[["saver", "Battery saver"], ["balanced", "Balanced"], ["high", "Sharp"]]} />
          </Field>
          <p className="cz-hint">Battery saver draws 30 frames a second at lower resolution, for slow screens.</p>
          <button className="cz-reset" onClick={reset}>
            Reset to defaults
          </button>
        </Group>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="cz-group">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="cz-field">
      <span className="cz-label">{label}</span>
      {children}
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="cz-seg" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Swatches({ value, options, onChange }: { value: string; options: { name: string; hex: string }[]; onChange: (hex: string) => void }) {
  const custom = !options.some((o) => o.hex === value);
  return (
    <div className="cz-swatches" role="radiogroup">
      {options.map((o) => (
        <button key={o.hex} role="radio" aria-checked={value === o.hex} aria-label={o.name} title={o.name} className={value === o.hex ? "cz-swatch on" : "cz-swatch"} style={{ background: o.hex }} onClick={() => onChange(o.hex)} />
      ))}
      <label className={custom ? "cz-swatch cz-custom on" : "cz-swatch cz-custom"} title="Pick any colour" style={custom ? { background: value } : undefined}>
        <Icon name="plus" size={20} />
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Pick any colour" />
      </label>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} className="cz-toggle" onClick={() => onChange(!on)}>
      <span>{label}</span>
      <span className={on ? "cz-switch on" : "cz-switch"} aria-hidden />
    </button>
  );
}

export type { Settings };
