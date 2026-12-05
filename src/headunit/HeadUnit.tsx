import { lazy, Suspense, useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import "./headunit.css";
import { useObd } from "../obd/ObdProvider";
import { ConnectPanel } from "../components/ConnectPanel";
import { LiveDashboard } from "../dashboard/Dashboard";
import { ComfortControl } from "../comfort/ComfortControl";
import { CustomizePanel } from "../settings/CustomizePanel";
import { SpeedReadout } from "../settings/SpeedReadout";
import { useSettings } from "../settings/SettingsProvider";
import { tempIn, tempUnit } from "../settings/settings";
import { TroubleCodesScreen } from "../dtc/TroubleCodesScreen";
import { StatusBar } from "../components/StatusBar";
import { Icon, type IconName } from "../components/Icon";
import { connectionStatus } from "../components/connectionStatus";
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

type Screen = "home" | "media" | "climate" | "phone" | "wheel" | "car" | "codes" | "style";

const SCREENS: { id: Screen; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "car", label: "Car", icon: "gauge" },
  { id: "codes", label: "Codes", icon: "engine" },
  { id: "climate", label: "Climate", icon: "fan" },
  { id: "media", label: "Media", icon: "music" },
  { id: "phone", label: "Phone", icon: "phone" },
  { id: "wheel", label: "Wheel", icon: "wheel" },
  { id: "style", label: "Style", icon: "palette" },
];
const SCREEN_IDS = SCREENS.map((s) => s.id);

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
export function useLiveValues(active: boolean): Record<string, number> {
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
export function useBody(simulated: boolean): BodyState | null {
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
  const { snapshot, sim, connection } = useObd();
  const [screen, setScreen] = useState<Screen>(() => {
    const saved = load("screen") as Screen | null;
    return saved && SCREEN_IDS.includes(saved) ? saved : "home";
  });
  const player = useMediaPlayer();
  const [lastPress, setLastPress] = useState<{ action: WheelAction; via: string; t: number } | null>(null);
  const values = useLiveValues(screen !== "car");
  const body = useBody(!!sim && snapshot.state === "connected" && !!snapshot.info?.carResponding && screen === "home");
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
          <button key={s.id} className={screen === s.id ? "hu-nav on" : "hu-nav"} aria-current={screen === s.id ? "page" : undefined} onClick={() => go(s.id)}>
            <Icon name={s.icon} size={26} />
            {s.label}
          </button>
        ))}
        <button className="hu-nav hu-exit" onClick={onExit} title="Back to the phone layout">
          <Icon name="exit" size={24} />
          Exit
        </button>
      </nav>

      <div className="hu-body">
        <TopBar values={values} simulated={!!sim} player={player} onStatus={() => go("car")} />
        <main className="hu-main">
          {screen === "home" && <Home values={values} connected={connected} body={body} player={player} go={go} />}
          {screen === "media" && <Media player={player} />}
          {screen === "phone" && <Phone />}
          {screen === "climate" && <Climate values={values} />}
          {screen === "car" && (
            <div className="hu-scroll">
              <ConnectPanel />
              {connected && <StatusBar onOpenCodes={() => go("codes")} />}
              <LiveDashboard />
            </div>
          )}
          {screen === "codes" && (
            <div className="hu-scroll">
              {!(connected && snapshot.info?.carResponding) && <ConnectPanel />}
              <TroubleCodesScreen autoRead sendCommand={connection && connected && snapshot.info?.carResponding ? connection.sendCommand : undefined} />
            </div>
          )}
          {screen === "style" && <CustomizePanel />}
          {screen === "wheel" && <Wheel lastPress={lastPress} onPress={(a) => handle(a, "screen")} />}
        </main>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- top bar

export function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);
  return now;
}


function TopBar({ values, simulated, player, onStatus }: { values: Record<string, number>; simulated: boolean; player: MediaPlayer; onStatus: () => void }) {
  const now = useClock();
  const { snapshot } = useObd();
  const status = connectionStatus(snapshot, simulated);
  const { settings } = useSettings();
  const outside = values["0146"];
  const t = player.state.tracks[player.state.index];
  return (
    <header className="hu-top">
      <span className="hu-clock">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
      {outside != null && <span className="hu-chip">Outside {Math.round(tempIn(outside, settings.units))}{tempUnit(settings.units)}</span>}
      {t && player.state.playing && (
        <span className="hu-chip hu-ellipsis">
          <Icon name="music" size={16} /> {trackTitle(t.name)}
        </span>
      )}
      <span className="hu-spacer" />
      <button className={`chip hu-status tone-${status.tone}`} onClick={onStatus} title="Connection">
        <span className={`status-dot tone-${status.tone}`} aria-hidden />
        {status.label}
      </button>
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
  const { settings: st, theme } = useSettings();
  const fmt = (v: number | undefined, f: (x: number) => string) => (v == null ? "—" : f(v));
  const t = player.state.tracks[player.state.index];
  const b = body ?? UNKNOWN_BODY;
  const alerts: { text: string; tone: "bad" | "warn" | "info" }[] = [
    ...lowTires(b).map((c) => ({ text: `Low tire: ${TIRE_NAMES[c]} ${b.tirePsi[c]} psi`, tone: "bad" as const })),
    ...openDoors(b).map((d) => ({ text: `${DOOR_NAMES[d]} open`, tone: "warn" as const })),
  ];
  return (
    <div className={`hu-home car-${st.carSide} car-${st.carSize}`}>
      <section className="hu-tile hu-speed">
        <Suspense fallback={null}>
          <CarScene speed={speed ?? 0} body={b} paint={st.paint} camera={st.camera} autoRotate={st.autoRotate} showRoad={st.showRoad} quality={st.quality} theme={theme} />
        </Suspense>
        <div className="hu-speed-overlay">
          <SpeedReadout kmh={speed} units={st.units} style={st.gauge} />
          {connected && !body && <div className="hu-scene-note">Doors, signals and tires aren't readable from the car yet</div>}
          {body && <div className="hu-scene-note">Doors, signals and tires are simulated. Low tire means under {LOW_PSI} psi (guess).</div>}
        </div>
        <div className="hu-signals" aria-label="Turn signals">
          <span className={b.blinker.left ? "hu-arrow on" : "hu-arrow"} role="img" aria-label={b.blinker.left ? "Left signal on" : "Left signal off"}>
            <Icon name="signalLeft" size={34} />
          </span>
          <span className={b.blinker.right ? "hu-arrow on" : "hu-arrow"} role="img" aria-label={b.blinker.right ? "Right signal on" : "Right signal off"}>
            <Icon name="signalRight" size={34} />
          </span>
        </div>
        <div className="hu-alerts">
          {alerts.map((a) => (
            <span key={a.text} className={`hu-alert ${a.tone}`}>
              {a.text}
            </span>
          ))}
        </div>
        <div className="hu-stats" onClick={() => go("car")} onKeyDown={activate(() => go("car"))} role="button" tabIndex={0} aria-label="Open live data">
          <Stat label="RPM" value={fmt(values["010C"], (v) => Math.round(v).toLocaleString())} />
          <Stat label="Coolant" value={fmt(values["0105"], (v) => `${Math.round(tempIn(v, st.units))}${tempUnit(st.units)}`)} />
          <Stat label="Fuel" value={fmt(values["012F"], (v) => `${Math.round(v)}%`)} />
          <Stat label="Battery" value={fmt(values["0142"], (v) => `${v.toFixed(1)} V`)} />
        </div>
        {!connected && (
          <button className="hu-btn primary hu-connect-cta" onClick={() => go("car")}>
            <Icon name="bluetooth" size={20} /> Connect
          </button>
        )}
      </section>

      <section className="hu-tile hu-now" onClick={() => go("media")} onKeyDown={activate(() => go("media"))} role="button" tabIndex={0} aria-label="Open media">
        <div className="hu-label">Now playing</div>
        <div className="hu-title hu-ellipsis">{t ? trackTitle(t.name) : "No music loaded"}</div>
        <div className="hu-row" onClick={(e) => e.stopPropagation()}>
          <button className="hu-btn" onClick={() => player.skip(-1)} aria-label="Previous">
            <Icon name="prev" />
          </button>
          <button className="hu-btn primary" onClick={player.playPause} aria-label={player.state.playing ? "Pause" : "Play"}>
            <Icon name={player.state.playing ? "pause" : "play"} size={26} />
          </button>
          <button className="hu-btn" onClick={() => player.skip(1)} aria-label="Next">
            <Icon name="next" />
          </button>
        </div>
      </section>

      <div className="hu-launches">
        <button className="hu-tile hu-launch" onClick={() => go("phone")}>
          <Icon name="phone" size={28} className="hu-icon-lg" />
          CarPlay / AA
        </button>
        <button className="hu-tile hu-launch" onClick={() => go("climate")}>
          <Icon name="fan" size={28} className="hu-icon-lg" />
          Climate
        </button>
        <button className="hu-tile hu-launch" onClick={() => go("codes")}>
          <Icon name="engine" size={28} className="hu-icon-lg" />
          Codes
        </button>
      </div>
    </div>
  );
}

/** Enter or Space on a div that acts as a button. */
const activate = (fn: () => void) => (e: ReactKeyboardEvent) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fn();
  }
};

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

export function Media({ player }: { player: MediaPlayer }) {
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
            <Icon name="prev" size={26} />
          </button>
          <button className="hu-btn primary big" onClick={player.playPause} disabled={!t} aria-label={state.playing ? "Pause" : "Play"}>
            <Icon name={state.playing ? "pause" : "play"} size={34} />
          </button>
          <button className="hu-btn" onClick={() => player.skip(1)} disabled={!t} aria-label="Next">
            <Icon name="next" size={26} />
          </button>
        </div>
        <div className="hu-row">
          <button className="hu-btn" onClick={player.toggleMute} aria-label={state.muted ? "Unmute" : "Mute"}>
            <Icon name={state.muted ? "mute" : "volUp"} size={26} />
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
            <Icon name="plus" size={18} /> Add music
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

export function Phone() {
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
          Common ones: ZLink (com.zjinnova.zlink), the Android Auto app itself (com.google.android.projection.gearhead). Find the right one in the head unit's Settings, under Apps.
        </p>
        <PackageField label="Bluetooth phone app (guess)" value={btPhone} onChange={(v) => { setBtPhone(v); save("btPhonePkg", v.trim()); }} />
        <PackageField label="Bluetooth music app (guess)" value={btMusic} onChange={(v) => { setBtMusic(v); save("btMusicPkg", v.trim()); }} />
        <p className="hu-note">Many Android head units use com.syu.bt for both. If a button opens the wrong thing, look up the app's name in the unit's Settings, under Apps.</p>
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

export function Climate({ values }: { values: Record<string, number> }) {
  const outside = values["0146"];
  const coolant = values["0105"];
  const { settings } = useSettings();
  const t = (c: number) => `${Math.round(tempIn(c, settings.units))}${tempUnit(settings.units)}`;
  // Heater output needs warm coolant. 50 °C is a rough guess for "blowing warm".
  const heaterReady = coolant != null ? coolant >= 50 : null;

  return (
    <div className="hu-scroll">
      <section className="hu-tile">
        <div className="hu-row wrap">
          <Stat label="Outside" value={outside == null ? "—" : t(outside)} />
          <Stat label="Engine coolant" value={coolant == null ? "—" : t(coolant)} />
          <Stat label="Heater" value={heaterReady == null ? "—" : heaterReady ? "Warm air ready" : "Warming up"} />
        </div>
        <p className="hu-note">Heater ready is estimated from coolant temperature (guess: above 122°F / 50°C).</p>
      </section>
      <ComfortControl />
    </div>
  );
}

// ---------------------------------------------------------------- steering wheel

export function Wheel({ lastPress, onPress }: { lastPress: { action: WheelAction; via: string; t: number } | null; onPress: (a: WheelAction) => void }) {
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
              <Icon name={WHEEL_ICON[w.action]} size={30} className="hu-wheel-icon" />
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

const WHEEL_ICON: Record<WheelAction, IconName> = {
  volUp: "volUp",
  volDown: "volDown",
  mute: "mute",
  next: "next",
  prev: "prev",
  playPause: "play",
  source: "source",
  voice: "mic",
};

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
