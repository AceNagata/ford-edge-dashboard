import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import "./headunit.css";
import { useObd } from "../obd/ObdProvider";
import { ConnectPanel } from "../components/ConnectPanel";
import { LiveDashboard } from "../dashboard/Dashboard";
// three.js is big, so the 3D view loads separately.
const CarScene = lazy(() => import("./CarScene").then((m) => ({ default: m.CarScene })));
import { DOOR_NAMES, LOW_PSI, TIRE_NAMES, UNKNOWN_BODY, lowTires, openDoors, simulateBody, type BodyState } from "./body";
import { useMediaPlayer, trackTitle, type MediaPlayer } from "./media";
import { actionForKey, isTypingTarget, MEDIA_SESSION_MAP, TEST_KEYS, WHEEL_ACTIONS, type WheelAction } from "./wheel";
import {
  BLUETOOTH_SETTINGS_URL,
  DEFAULT_BT_MUSIC_PACKAGE,
  DEFAULT_BT_PHONE_PACKAGE,
  DEFAULT_PROJECTION_PACKAGE,
  DIALER_URL,
  intentUrl,
  isAndroid,
  isValidPackage,
} from "./projection";

type Screen = "home" | "media" | "climate" | "phone" | "wheel" | "car";

const SCREENS: { id: Screen; label: string; icon: string }[] = [
  { id: "home", label: "Home", icon: "⌂" },
  { id: "media", label: "Media", icon: "♫" },
  { id: "phone", label: "Phone", icon: "◱" },
  { id: "climate", label: "Climate", icon: "❄" },
  { id: "car", label: "Car", icon: "⏱" },
  { id: "wheel", label: "Wheel", icon: "◎" },
];

/** Screens the MEDIA wheel button cycles through. */
const SOURCE_CYCLE: Screen[] = ["home", "media", "phone"];

/** PIDs the head unit's own screens read. */
const HEAD_PIDS = ["010D", "010C", "0105", "012F", "0142", "0146"];

function load(key: string): string | null {
  try {
    return localStorage.getItem(`hu.${key}`);
  } catch {
    return null;
  }
}
function save(key: string, v: string) {
  try {
    localStorage.setItem(`hu.${key}`, v);
  } catch {
    /* storage blocked: fine */
  }
}

/** Latest value per PID from the current live source, while `active`. */
function useLiveValues(active: boolean): Record<string, number> {
  const { live } = useObd();
  const [values, setValues] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!live || !active) return;
    live.setPids(HEAD_PIDS);
    const pending: Record<string, number> = {};
    const unsub = live.subscribe((s) => {
      pending[s.pid] = s.value;
    });
    const id = setInterval(() => setValues((v) => ({ ...v, ...pending })), 250);
    return () => {
      unsub();
      clearInterval(id);
    };
  }, [live, active]);
  useEffect(() => {
    if (!live) setValues({});
  }, [live]);
  return values;
}

/** Doors, blinkers and tires. Only the simulator provides these for now (see body.ts). */
function useBody(simulated: boolean): BodyState | null {
  const [b, setB] = useState<BodyState | null>(null);
  useEffect(() => {
    if (!simulated) {
      setB(null);
      return;
    }
    const start = Date.now();
    const tick = () => setB(simulateBody((Date.now() - start) / 1000));
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [simulated]);
  return b;
}

export interface HeadUnitProps {
  onExit: () => void;
}

/**
 * Full-screen, landscape layout for a screen mounted in the dash
 * (built for 1024×600 and 1280×720 Android head units).
 */
export function HeadUnit({ onExit }: HeadUnitProps) {
  const { snapshot, sim } = useObd();
  const [screen, setScreen] = useState<Screen>(() => (load("screen") as Screen) ?? "home");
  const player = useMediaPlayer();
  const [lastPress, setLastPress] = useState<{ action: WheelAction; via: string; t: number } | null>(null);
  const values = useLiveValues(screen !== "car");
  const body = useBody(!!sim && snapshot.state === "connected" && screen === "home");
  const screenRef = useRef(screen);
  screenRef.current = screen;

  const go = useCallback((s: Screen) => {
    setScreen(s);
    save("screen", s);
  }, []);

  const handle = useCallback(
    (action: WheelAction, via: string) => {
      setLastPress({ action, via, t: Date.now() });
      switch (action) {
        case "volUp":
          return player.changeVolume(0.05);
        case "volDown":
          return player.changeVolume(-0.05);
        case "mute":
          return player.toggleMute();
        case "next":
          return player.skip(1);
        case "prev":
          return player.skip(-1);
        case "playPause":
          return player.playPause();
        case "source": {
          const i = SOURCE_CYCLE.indexOf(screenRef.current);
          return go(SOURCE_CYCLE[(i + 1) % SOURCE_CYCLE.length]);
        }
        case "voice":
          return go("phone");
      }
    },
    [player, go],
  );

  // Steering wheel buttons arrive as media keys (via the head unit's SWC learning).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = actionForKey(e.key);
      if (!a) return;
      e.preventDefault();
      handle(a, `key ${e.key}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handle]);

  // ...or as Media Session actions, when the unit routes them to the playing app.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    for (const [name, a] of MEDIA_SESSION_MAP) {
      try {
        navigator.mediaSession.setActionHandler(name, () => handle(a, `media ${name}`));
      } catch {
        /* unsupported action */
      }
    }
    return () => {
      for (const [name] of MEDIA_SESSION_MAP) {
        try {
          navigator.mediaSession.setActionHandler(name, null);
        } catch {
          /* ignore */
        }
      }
    };
  }, [handle]);

  const connected = snapshot.state === "connected";

  return (
    <div className="hu">
      <nav className="hu-rail" aria-label="Screens">
        {SCREENS.map((s) => (
          <button key={s.id} className={screen === s.id ? "hu-nav on" : "hu-nav"} aria-current={screen === s.id} onClick={() => go(s.id)}>
            <span className="hu-icon" aria-hidden>
              {s.icon}
            </span>
            {s.label}
          </button>
        ))}
        <button className="hu-nav hu-exit" onClick={onExit} title="Back to the phone layout">
          <span className="hu-icon" aria-hidden>
            ⇱
          </span>
          Exit
        </button>
      </nav>

      <div className="hu-body">
        <TopBar values={values} connected={connected} simulated={!!sim} player={player} />
        <main className="hu-main">
          {screen === "home" && <Home values={values} connected={connected} body={body} player={player} go={go} />}
          {screen === "media" && <Media player={player} />}
          {screen === "phone" && <Phone />}
          {screen === "climate" && <Climate values={values} connected={connected} simulated={!!sim} />}
          {screen === "car" && (
            <div className="hu-scroll">
              <ConnectPanel />
              <LiveDashboard />
            </div>
          )}
          {screen === "wheel" && <Wheel lastPress={lastPress} onPress={(a) => handle(a, "screen")} />}
        </main>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- top bar

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const cToF = (c: number) => (c * 9) / 5 + 32;
const kmhToMph = (k: number) => k * 0.621371;

function TopBar({ values, connected, simulated, player }: { values: Record<string, number>; connected: boolean; simulated: boolean; player: MediaPlayer }) {
  const now = useClock();
  const outside = values["0146"];
  const t = player.state.tracks[player.state.index];
  return (
    <header className="hu-top">
      <span className="hu-clock">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
      {outside != null && <span className="hu-chip">Outside {Math.round(cToF(outside))}°F</span>}
      {t && player.state.playing && <span className="hu-chip hu-ellipsis">♫ {trackTitle(t.name)}</span>}
      <span className="hu-spacer" />
      <span className={connected ? "hu-chip ok" : "hu-chip"}>
        <span className="hu-dot" aria-hidden />
        {connected ? (simulated ? "Simulator" : "Car connected") : "Not connected"}
      </span>
    </header>
  );
}

// ---------------------------------------------------------------- home

function Home({
  values,
  connected,
  body,
  player,
  go,
}: {
  values: Record<string, number>;
  connected: boolean;
  body: BodyState | null;
  player: MediaPlayer;
  go: (s: Screen) => void;
}) {
  const speed = values["010D"];
  const fmt = (v: number | undefined, f: (x: number) => string) => (v == null ? "—" : f(v));
  const t = player.state.tracks[player.state.index];
  const b = body ?? UNKNOWN_BODY;
  const alerts: { text: string; tone: "bad" | "warn" | "info" }[] = [
    ...lowTires(b).map((c) => ({ text: `Low tire: ${TIRE_NAMES[c]} ${b.tirePsi[c]} psi`, tone: "bad" as const })),
    ...openDoors(b).map((d) => ({ text: `${DOOR_NAMES[d]} open`, tone: "warn" as const })),
  ];
  return (
    <div className="hu-home">
      <section className="hu-tile hu-speed">
        <Suspense fallback={null}>
          <CarScene speed={speed ?? 0} body={b} />
        </Suspense>
        <div className="hu-speed-overlay">
          <div className="hu-big">{fmt(speed, (v) => String(Math.round(kmhToMph(v))))}</div>
          <div className="hu-label">mph</div>
          {connected && !body && <div className="hu-scene-note">Doors, signals and tires aren't readable from the car yet</div>}
          {body && <div className="hu-scene-note">Doors, signals and tires are simulated. Low tire means under {LOW_PSI} psi (guess).</div>}
        </div>
        <div className="hu-signals" aria-label="Turn signals">
          <span className={b.blinker.left ? "hu-arrow on" : "hu-arrow"} aria-label={b.blinker.left ? "Left signal on" : "Left signal off"}>
            ◀
          </span>
          <span className={b.blinker.right ? "hu-arrow on" : "hu-arrow"} aria-label={b.blinker.right ? "Right signal on" : "Right signal off"}>
            ▶
          </span>
        </div>
        <div className="hu-alerts">
          {alerts.map((a) => (
            <span key={a.text} className={`hu-alert ${a.tone}`}>
              {a.text}
            </span>
          ))}
        </div>
        <div className="hu-stats" onClick={() => go("car")} role="button" tabIndex={0}>
          <Stat label="RPM" value={fmt(values["010C"], (v) => Math.round(v).toLocaleString())} />
          <Stat label="Coolant" value={fmt(values["0105"], (v) => `${Math.round(cToF(v))}°F`)} />
          <Stat label="Fuel" value={fmt(values["012F"], (v) => `${Math.round(v)}%`)} />
          <Stat label="Battery" value={fmt(values["0142"], (v) => `${v.toFixed(1)} V`)} />
        </div>
        {!connected && <p className="hu-hint hu-hint-float">Open Car to connect the adapter or start the simulator.</p>}
      </section>

      <section className="hu-tile hu-now" onClick={() => go("media")} role="button" tabIndex={0}>
        <div className="hu-label">Now playing</div>
        <div className="hu-title hu-ellipsis">{t ? trackTitle(t.name) : "No music loaded"}</div>
        <div className="hu-row" onClick={(e) => e.stopPropagation()}>
          <button className="hu-btn" onClick={() => player.skip(-1)} aria-label="Previous">
            ⏮
          </button>
          <button className="hu-btn primary" onClick={player.playPause} aria-label={player.state.playing ? "Pause" : "Play"}>
            {player.state.playing ? "⏸" : "▶"}
          </button>
          <button className="hu-btn" onClick={() => player.skip(1)} aria-label="Next">
            ⏭
          </button>
        </div>
      </section>

      <button className="hu-tile hu-launch" onClick={() => go("phone")}>
        <span className="hu-icon-lg" aria-hidden>
          ◱
        </span>
        CarPlay / Android Auto
      </button>
      <button className="hu-tile hu-launch" onClick={() => go("climate")}>
        <span className="hu-icon-lg" aria-hidden>
          ❄
        </span>
        Climate
      </button>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="hu-stat">
      <span className="hu-label">{label}</span>
      <span className="hu-val">{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------- media

function fmtTime(s: number) {
  if (!Number.isFinite(s) || s <= 0) return "0:00";
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

function Media({ player }: { player: MediaPlayer }) {
  const { state } = player;
  const t = state.tracks[state.index];
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="hu-media">
      <section className="hu-tile hu-player">
        <div className="hu-label">Music from this device</div>
        <div className="hu-title hu-ellipsis">{t ? trackTitle(t.name) : "No music loaded"}</div>
        <input
          className="hu-seek"
          type="range"
          min={0}
          max={state.duration || 1}
          step={1}
          value={Math.min(state.position, state.duration || 1)}
          onChange={(e) => player.seek(Number(e.target.value))}
          disabled={!t}
          aria-label="Position"
        />
        <div className="hu-row spread hu-muted">
          <span>{fmtTime(state.position)}</span>
          <span>{fmtTime(state.duration)}</span>
        </div>
        <div className="hu-row center">
          <button className="hu-btn" onClick={() => player.skip(-1)} disabled={!t} aria-label="Previous">
            ⏮
          </button>
          <button className="hu-btn primary big" onClick={player.playPause} disabled={!t} aria-label={state.playing ? "Pause" : "Play"}>
            {state.playing ? "⏸" : "▶"}
          </button>
          <button className="hu-btn" onClick={() => player.skip(1)} disabled={!t} aria-label="Next">
            ⏭
          </button>
        </div>
        <div className="hu-row">
          <button className="hu-btn" onClick={player.toggleMute} aria-label={state.muted ? "Unmute" : "Mute"}>
            {state.muted ? "🔇" : "🔊"}
          </button>
          <input
            className="hu-vol"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={state.volume}
            onChange={(e) => player.setVolume(Number(e.target.value))}
            aria-label="Volume"
          />
          <span className="hu-muted">{Math.round(state.volume * 100)}%</span>
        </div>
        <p className="hu-note">This volume is the app's own. The car's speaker volume is set by the head unit and its knob.</p>
      </section>

      <section className="hu-tile hu-list">
        <div className="hu-row spread">
          <div className="hu-label">Songs ({state.tracks.length})</div>
          <button className="hu-btn small" onClick={() => fileRef.current?.click()}>
            + Add music
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) player.addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
        {state.tracks.length === 0 ? (
          <p className="hu-muted">Pick songs from a USB stick or the unit's storage. To play from your phone (Spotify, podcasts, anything), pair it over Bluetooth on the Phone screen and use Bluetooth music, or use CarPlay / Android Auto.</p>
        ) : (
          <ol className="hu-tracks">
            {state.tracks.map((tr, i) => (
              <li key={tr.url}>
                <button className={i === state.index ? "hu-track on" : "hu-track"} onClick={() => player.select(i)}>
                  {trackTitle(tr.name)}
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- phone projection

function Phone() {
  const [pkg, setPkg] = useState(() => load("projectionPkg") ?? DEFAULT_PROJECTION_PACKAGE);
  const url = intentUrl(pkg);
  const android = isAndroid();
  const [btPhone, setBtPhone] = useState(() => load("btPhonePkg") ?? DEFAULT_BT_PHONE_PACKAGE);
  const [btMusic, setBtMusic] = useState(() => load("btMusicPkg") ?? DEFAULT_BT_MUSIC_PACKAGE);
  return (
    <div className="hu-scroll">
      <section className="hu-tile">
        <h2>Apple CarPlay and Android Auto</h2>
        <p>
          These can't run inside this app. Apple and Google only allow them in certified head units, so they run in the head unit's own phone-link app.
          This button opens that app, and the wheel buttons and steering controls go back to it.
        </p>
        <div className="hu-row">
          {android && url ? (
            <a className="hu-btn primary big-link" href={url}>
              Open CarPlay / Android Auto
            </a>
          ) : (
            <button className="hu-btn primary" disabled>
              Open CarPlay / Android Auto
            </button>
          )}
        </div>
        {!android && <p className="hu-note">Only works on an Android head unit. On this device the button is turned off.</p>}
      </section>
      <section className="hu-tile">
        <h2>Bluetooth calls and music</h2>
        <p>
          The head unit's own Bluetooth does this: pair your phone once and it plays music through the car speakers and handles calls through the speakers and a
          microphone. Answer or end a call with the steering wheel phone button (once the unit has learned it) or on the unit's call screen. This app can't take calls
          itself, but these buttons jump straight to the right screen.
        </p>
        <div className="hu-row wrap-tight">
          <LaunchButton href={android ? BLUETOOTH_SETTINGS_URL : null} label="Pair a phone" />
          <LaunchButton href={android ? (intentUrl(btPhone) ?? DIALER_URL) : null} label="Bluetooth phone" />
          <LaunchButton href={android ? intentUrl(btMusic) : null} label="Bluetooth music" />
        </div>
        {!android && <p className="hu-note">These buttons only work on an Android head unit.</p>}
      </section>
      <section className="hu-tile">
        <h2>Head unit's phone app</h2>
        <label className="hu-field">
          <span className="hu-label">Android package name (guess until we know the head unit)</span>
          <input
            value={pkg}
            onChange={(e) => {
              setPkg(e.target.value);
              save("projectionPkg", e.target.value.trim());
            }}
            spellCheck={false}
            aria-invalid={!isValidPackage(pkg)}
          />
        </label>
        {!isValidPackage(pkg) && <p className="hu-warn">That doesn't look like a package name, e.g. com.zjinnova.zlink.</p>}
        <p className="hu-note">
          Common ones: ZLink (com.zjinnova.zlink), the Android Auto app itself (com.google.android.projection.gearhead). Find the right one under the head unit's Settings → Apps.
        </p>
        <PackageField label="Bluetooth phone app (guess)" value={btPhone} onChange={(v) => { setBtPhone(v); save("btPhonePkg", v.trim()); }} />
        <PackageField label="Bluetooth music app (guess)" value={btMusic} onChange={(v) => { setBtMusic(v); save("btMusicPkg", v.trim()); }} />
        <p className="hu-note">Many Android head units use com.syu.bt for both. If a button opens the wrong thing, look up the app's name under the unit's Settings → Apps.</p>
      </section>
    </div>
  );
}

function LaunchButton({ href, label }: { href: string | null; label: string }) {
  return href ? (
    <a className="hu-btn" href={href}>
      {label}
    </a>
  ) : (
    <button className="hu-btn" disabled>
      {label}
    </button>
  );
}

function PackageField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="hu-field">
      <span className="hu-label">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} aria-invalid={!isValidPackage(value)} />
    </label>
  );
}

// ---------------------------------------------------------------- climate

interface ClimatePreview {
  tempF: number;
  fan: number;
  mode: "face" | "bi" | "floor" | "defrost";
  ac: boolean;
  recirc: boolean;
}

function Climate({ values, connected, simulated }: { values: Record<string, number>; connected: boolean; simulated: boolean }) {
  const outside = values["0146"];
  const coolant = values["0105"];
  // Heater output needs warm coolant. 50 °C is a rough guess for "blowing warm".
  const heaterReady = coolant != null ? coolant >= 50 : null;
  const [p, setP] = useState<ClimatePreview>({ tempF: 72, fan: 3, mode: "face", ac: true, recirc: false });
  const previewOn = connected && simulated;
  const set = (patch: Partial<ClimatePreview>) => previewOn && setP((x) => ({ ...x, ...patch }));

  return (
    <div className="hu-scroll">
      <section className="hu-tile">
        <div className="hu-row wrap">
          <Stat label="Outside" value={outside == null ? "—" : `${Math.round(cToF(outside))}°F`} />
          <Stat label="Engine coolant" value={coolant == null ? "—" : `${Math.round(cToF(coolant))}°F`} />
          <Stat label="Heater" value={heaterReady == null ? "—" : heaterReady ? "Warm air ready" : "Warming up"} />
        </div>
        <p className="hu-note">Heater ready is estimated from coolant temperature (guess: above 122°F / 50°C).</p>
      </section>

      <section className="hu-tile hu-climate">
        <div className="hu-row spread">
          <h2>Climate controls</h2>
          <span className="hu-badge">{previewOn ? "Simulator preview" : "Not connected to the car's climate"}</span>
        </div>
        <p className="hu-warn">
          Use the climate knobs on the dash. These controls don't change anything in the car. Controlling the climate from the screen would need a separate interface on Ford's comfort network
          (MS-CAN) and decoding the climate panel's messages, which isn't built.
          {previewOn ? " With the simulator on, you can try the layout here." : ""}
        </p>
        <div className={previewOn ? "hu-climate-grid" : "hu-climate-grid off"} aria-disabled={!previewOn}>
          <div className="hu-ctrl">
            <span className="hu-label">Temperature</span>
            <div className="hu-row center">
              <button className="hu-btn" disabled={!previewOn} onClick={() => set({ tempF: Math.max(60, p.tempF - 1) })} aria-label="Cooler">
                −
              </button>
              <span className="hu-big sm">{p.tempF}°</span>
              <button className="hu-btn" disabled={!previewOn} onClick={() => set({ tempF: Math.min(85, p.tempF + 1) })} aria-label="Warmer">
                +
              </button>
            </div>
          </div>
          <div className="hu-ctrl">
            <span className="hu-label">Fan</span>
            <div className="hu-row center">
              <button className="hu-btn" disabled={!previewOn} onClick={() => set({ fan: Math.max(0, p.fan - 1) })} aria-label="Fan down">
                −
              </button>
              <span className="hu-big sm">{p.fan === 0 ? "Off" : p.fan}</span>
              <button className="hu-btn" disabled={!previewOn} onClick={() => set({ fan: Math.min(7, p.fan + 1) })} aria-label="Fan up">
                +
              </button>
            </div>
          </div>
          <div className="hu-ctrl wide">
            <span className="hu-label">Airflow</span>
            <div className="hu-row">
              {(
                [
                  ["face", "Face"],
                  ["bi", "Face + feet"],
                  ["floor", "Feet"],
                  ["defrost", "Defrost"],
                ] as [ClimatePreview["mode"], string][]
              ).map(([m, label]) => (
                <button key={m} className={p.mode === m ? "hu-btn on" : "hu-btn"} disabled={!previewOn} onClick={() => set({ mode: m })}>
                  {label}
                </button>
              ))}
              <button className={p.ac ? "hu-btn on" : "hu-btn"} disabled={!previewOn} onClick={() => set({ ac: !p.ac })}>
                A/C
              </button>
              <button className={p.recirc ? "hu-btn on" : "hu-btn"} disabled={!previewOn} onClick={() => set({ recirc: !p.recirc })}>
                Recirculate
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- steering wheel

function Wheel({ lastPress, onPress }: { lastPress: { action: WheelAction; via: string; t: number } | null; onPress: (a: WheelAction) => void }) {
  const [flash, setFlash] = useState<WheelAction | null>(null);
  useEffect(() => {
    if (!lastPress) return;
    setFlash(lastPress.action);
    const id = setTimeout(() => setFlash(null), 600);
    return () => clearTimeout(id);
  }, [lastPress]);

  return (
    <div className="hu-scroll">
      <section className="hu-tile">
        <h2>Steering wheel buttons</h2>
        <p>
          Press a button on the wheel and it lights up here. If nothing lights up, the head unit hasn't learned that button yet: open its steering wheel setup
          and set each button to the media key in the table.
        </p>
        <div className="hu-wheel-grid">
          {WHEEL_ACTIONS.map((w) => (
            <button key={w.action} className={flash === w.action ? "hu-wheel on" : "hu-wheel"} onClick={() => onPress(w.action)}>
              <span className="hu-wheel-btn">{w.wheel}</span>
              <span>{w.label}</span>
            </button>
          ))}
        </div>
        <p className="hu-muted">
          Last press: {lastPress ? `${WHEEL_ACTIONS.find((w) => w.action === lastPress.action)?.label} (${lastPress.via})` : "none yet"}
        </p>
      </section>
      <section className="hu-tile">
        <h2>Set-up table</h2>
        <table className="hu-table">
          <thead>
            <tr>
              <th>Wheel button (guess)</th>
              <th>Set head unit to</th>
              <th>Does</th>
              <th>Laptop key</th>
            </tr>
          </thead>
          <tbody>
            {WHEEL_ACTIONS.map((w) => (
              <tr key={w.action}>
                <td>{w.wheel}</td>
                <td>{ANDROID_KEY[w.action]}</td>
                <td>{w.label}</td>
                <td>
                  <kbd>{TEST_KEYS[w.action]}</kbd>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hu-note">
          The buttons on a 2009 Edge wheel are a guess from photos. They reach an aftermarket head unit through its CAN box or a steering wheel adapter such as the Axxess ASWC-1.
          This app only listens; it never sends anything to the car.
        </p>
      </section>
    </div>
  );
}

const ANDROID_KEY: Record<WheelAction, ReactNode> = {
  volUp: "Volume +",
  volDown: "Volume −",
  mute: "Mute",
  next: "Next",
  prev: "Previous",
  playPause: "Play / Pause",
  source: "Mode / Source",
  voice: "Voice / Assistant",
};
