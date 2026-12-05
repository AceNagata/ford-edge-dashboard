import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import "../headunit/headunit.css";
import "./portrait.css";
import { useObd } from "../obd/ObdProvider";
import { ConnectPanel } from "../components/ConnectPanel";
import { LiveDashboard } from "../dashboard/Dashboard";
import { TroubleCodesScreen } from "../dtc/TroubleCodesScreen";
import { CustomizePanel } from "../settings/CustomizePanel";
import { SpeedReadout } from "../settings/SpeedReadout";
import { useSettings } from "../settings/SettingsProvider";
import { tempIn, tempUnit, type PortraitLayout } from "../settings/settings";
import { Climate, Media, Phone, Wheel, useBody, useClock, useLiveValues } from "../headunit/HeadUnit";
import { DOOR_NAMES, LOW_PSI, TIRE_NAMES, UNKNOWN_BODY, lowTires, openDoors, type BodyState } from "../headunit/body";
import { trackTitle, useMediaPlayer, type MediaPlayer } from "../headunit/media";
import { actionForKey, isTypingTarget, MEDIA_SESSION_MAP, type WheelAction } from "../headunit/wheel";
import { DEFAULT_PROJECTION_PACKAGE, intentUrl, isAndroid } from "../headunit/projection";
import { ClimateStrip } from "./ClimateStrip";
import { SLOT_LABELS } from "./climate";
import { Icon, type IconName } from "../components/Icon";

const CarScene = lazy(() => import("../headunit/CarScene").then((m) => ({ default: m.CarScene })));

export type PScreen = "home" | "car" | "codes" | "media" | "phone" | "climate" | "wheel" | "style";

const SCREENS: { id: PScreen; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "car", label: "Gauges", icon: "gauge" },
  { id: "codes", label: "Codes", icon: "engine" },
  { id: "media", label: "Media", icon: "music" },
  { id: "phone", label: "Phone", icon: "phone" },
  { id: "climate", label: "Climate", icon: "fan" },
  { id: "wheel", label: "Wheel", icon: "wheel" },
  { id: "style", label: "Style", icon: "palette" },
];

const SOURCE_CYCLE: PScreen[] = ["home", "media", "phone"];

function loadScreen(): PScreen {
  try {
    const v = localStorage.getItem("pu.screen") as PScreen | null;
    return v && SCREENS.some((s) => s.id === v) ? v : "home";
  } catch {
    return "home";
  }
}

/** The same steering wheel input the wide layout listens to (media keys and Media Session). */
function useWheelInput(handle: (a: WheelAction, via: string) => void) {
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
}

/**
 * Full-screen layout for a tall (portrait) screen: a vertical head unit
 * (768×1024, 800×1280) or a phone held upright. Four arrangements, picked in
 * Customize. The climate strip stays at the bottom of every screen.
 */
export function PortraitUnit({ layout, onExit }: { layout: PortraitLayout; onExit: () => void }) {
  const { snapshot, sim, connection } = useObd();
  const connected = snapshot.state === "connected";
  const [screen, setScreen] = useState<PScreen>(loadScreen);
  const player = useMediaPlayer();
  const values = useLiveValues(screen !== "car");
  const body = useBody(!!sim && connected);
  const [lastPress, setLastPress] = useState<{ action: WheelAction; via: string; t: number } | null>(null);
  const screenRef = useRef(screen);
  screenRef.current = screen;

  const go = useCallback((s: PScreen) => {
    setScreen(s);
    try {
      localStorage.setItem("pu.screen", s);
    } catch {
      /* storage blocked */
    }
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
  useWheelInput(handle);

  const sendCommand = connection && connected ? connection.sendCommand : undefined;
  const page = (s: PScreen) => {
    switch (s) {
      case "car":
        return (
          <div className="hu-scroll">
            <ConnectPanel />
            <LiveDashboard />
          </div>
        );
      case "codes":
        return (
          <div className="hu-scroll">
            <TroubleCodesScreen sendCommand={sendCommand} />
          </div>
        );
      case "media":
        return <Media player={player} />;
      case "phone":
        return <Phone />;
      case "climate":
        return (
          <div className="hu-scroll">
            <section className="hu-tile">
              <h2>Link the climate strip to the car</h2>
              <p className="hu-note">
                Teach each panel button below in learn mode, using exactly these names, and the strip at the bottom will find them: {Object.values(SLOT_LABELS).join(", ")}.
              </p>
            </section>
            <Climate values={values} />
          </div>
        );
      case "wheel":
        return <Wheel lastPress={lastPress} onPress={(a) => handle(a, "screen")} />;
      case "style":
        return (
          <div className="hu-scroll">
            <CustomizePanel />
          </div>
        );
      default:
        return null;
    }
  };

  const b = body ?? UNKNOWN_BODY;
  const shared = { values, connected, body, b, player, go };
  const nav = <Nav screen={screen} go={go} />;
  const strip = <ClimateStrip onOpenClimate={() => go("climate")} />;

  return (
    <div className={`hu pu pu-layout-${layout}`}>
      <StatusBar values={values} connected={connected} simulated={!!sim} onExit={onExit} />

      {layout === "car-top" && (
        <>
          {screen === "home" ? <CarHero {...shared} /> : <SlimCar {...shared} />}
          {nav}
          <main className="pu-main">{screen === "home" ? <Tiles {...shared} /> : page(screen)}</main>
        </>
      )}

      {layout === "feed" && (
        <>
          <main className="pu-main">{screen === "home" ? <Feed {...shared} /> : page(screen)}</main>
          {nav}
        </>
      )}

      {layout === "phone-feed" && (
        <>
          {screen === "home" ? (
            <>
              <div className="pu-phone-pane">
                <Projection compact />
              </div>
              <HomeCards {...shared} />
            </>
          ) : (
            <main className="pu-main">{page(screen)}</main>
          )}
          {nav}
        </>
      )}

      {layout === "phone-top" && (
        <>
          <main className="pu-main">{screen === "home" ? <Projection /> : page(screen)}</main>
          <CarSummary {...shared} />
          {nav}
        </>
      )}

      {strip}
    </div>
  );
}

type Shared = {
  values: Record<string, number>;
  connected: boolean;
  body: BodyState | null;
  b: BodyState;
  player: MediaPlayer;
  go: (s: PScreen) => void;
};

// ---------------------------------------------------------------- chrome

function StatusBar({ values, connected, simulated, onExit }: { values: Record<string, number>; connected: boolean; simulated: boolean; onExit: () => void }) {
  const now = useClock();
  const { settings } = useSettings();
  const outside = values["0146"];
  return (
    <header className="hu-top pu-top">
      <span className="hu-clock">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
      {outside != null && (
        <span className="hu-chip">
          Outside {Math.round(tempIn(outside, settings.units))}
          {tempUnit(settings.units)}
        </span>
      )}
      <span className="hu-spacer" />
      <span className={connected ? "hu-chip ok" : "hu-chip"}>
        <span className="hu-dot" aria-hidden />
        {connected ? (simulated ? "Simulator" : "Car connected") : "Not connected"}
      </span>
      <button className="pu-exit" onClick={onExit} aria-label="Exit in-dash mode" title="Back to the phone layout">
        <Icon name="exit" />
      </button>
    </header>
  );
}

function Nav({ screen, go }: { screen: PScreen; go: (s: PScreen) => void }) {
  return (
    <nav className="pu-nav" aria-label="Screens">
      {SCREENS.map((s) => (
        <button key={s.id} className={screen === s.id ? "pu-tab on" : "pu-tab"} aria-current={screen === s.id} onClick={() => go(s.id)}>
          <Icon name={s.icon} size={22} />
          <span>{s.label}</span>
        </button>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------- shared bits

function useAlerts(b: BodyState) {
  return [
    ...lowTires(b).map((c) => ({ text: `Low tire: ${TIRE_NAMES[c]} ${b.tirePsi[c]} psi`, tone: "bad" as const })),
    ...openDoors(b).map((d) => ({ text: `${DOOR_NAMES[d]} open`, tone: "warn" as const })),
  ];
}

function Alerts({ b }: { b: BodyState }) {
  const alerts = useAlerts(b);
  if (!alerts.length) return null;
  return (
    <div className="pu-alerts">
      {alerts.map((a) => (
        <span key={a.text} className={`hu-alert ${a.tone}`}>
          {a.text}
        </span>
      ))}
    </div>
  );
}

function Scene({ b, speed }: { b: BodyState; speed: number | undefined }) {
  const { settings: st, theme } = useSettings();
  return (
    <Suspense fallback={null}>
      <CarScene speed={speed ?? 0} body={b} paint={st.paint} camera={st.camera} autoRotate={st.autoRotate} showRoad={st.showRoad} quality={st.quality} theme={theme} touchAction="pan-y" />
    </Suspense>
  );
}

const fmt = (v: number | undefined, f: (x: number) => string) => (v == null ? "—" : f(v));

function stats(values: Record<string, number>, units: "us" | "metric") {
  return [
    { label: "RPM", value: fmt(values["010C"], (v) => Math.round(v).toLocaleString()) },
    { label: "Coolant", value: fmt(values["0105"], (v) => `${Math.round(tempIn(v, units))}${tempUnit(units)}`) },
    { label: "Fuel", value: fmt(values["012F"], (v) => `${Math.round(v)}%`) },
    { label: "Battery", value: fmt(values["0142"], (v) => `${v.toFixed(1)} V`) },
  ];
}

function SceneNote({ connected, body }: { connected: boolean; body: BodyState | null }) {
  if (body) return <p className="pu-scene-note">Doors, signals and tires are simulated. Low tire means under {LOW_PSI} psi (guess).</p>;
  if (connected) return <p className="pu-scene-note">Doors, signals and tires aren't readable from the car yet.</p>;
  return <p className="pu-scene-note">Open Gauges to connect the adapter or start the simulator.</p>;
}

// ---------------------------------------------------------------- A: car on top

function CarHero({ values, connected, body, b }: Shared) {
  const { settings: st } = useSettings();
  return (
    <section className="pu-hero">
      <div className="pu-scene">
        <Scene b={b} speed={values["010D"]} />
      </div>
      <div className="pu-hero-speed">
        <SpeedReadout kmh={values["010D"]} units={st.units} style={st.gauge} />
        <SceneNote connected={connected} body={body} />
      </div>
      <Alerts b={b} />
    </section>
  );
}

function SlimCar({ values, b }: Shared) {
  const { settings: st } = useSettings();
  return (
    <section className="pu-slim">
      <SpeedReadout kmh={values["010D"]} units={st.units} style="digital" />
      <Alerts b={b} />
    </section>
  );
}

function Tiles({ values, go }: Shared) {
  const { settings: st } = useSettings();
  return (
    <div className="pu-tiles">
      {stats(values, st.units).map((s) => (
        <button key={s.label} className="hu-tile pu-tile" onClick={() => go("car")}>
          <span className="hu-label">{s.label}</span>
          <span className="pu-tile-val">{s.value}</span>
        </button>
      ))}
      <button className="hu-tile pu-tile" onClick={() => go("car")}>
        <span className="hu-label">Outside</span>
        <span className="pu-tile-val">{fmt(values["0146"], (v) => `${Math.round(tempIn(v, st.units))}${tempUnit(st.units)}`)}</span>
      </button>
      <button className="hu-tile pu-tile" onClick={() => go("codes")}>
        <span className="hu-label">Trouble codes</span>
        <span className="pu-tile-val pu-accent">Check</span>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- B: card feed

function Feed({ values, connected, body, b, player, go }: Shared) {
  const { settings: st } = useSettings();
  const alerts = useAlerts(b);
  const t = player.state.tracks[player.state.index];
  return (
    <div className="hu-scroll pu-feed">
      <section className="hu-tile pu-card pu-speed-card">
        <SpeedReadout kmh={values["010D"]} units={st.units} style={st.gauge} />
        <div className="pu-mini-stats">
          {stats(values, st.units).map((s) => (
            <div key={s.label}>
              <span className="hu-label">{s.label}</span>
              <span className="pu-mini-val">{s.value}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="hu-tile pu-card pu-car-card">
        <div className="pu-scene">
          <Scene b={b} speed={values["010D"]} />
        </div>
        <SceneNote connected={connected} body={body} />
      </section>

      {alerts.map((a) => (
        <section key={a.text} className={`hu-tile pu-card pu-alert-card ${a.tone}`}>
          <span className="pu-card-title">{a.text}</span>
          {a.tone === "bad" && <span className="hu-note">Placard pressure 35 psi is a guess until checked on the door.</span>}
        </section>
      ))}

      <section className="hu-tile pu-card pu-row-card">
        <div>
          <span className="hu-label">Trouble codes</span>
          <span className="pu-card-title">{connected ? "Scan for stored codes" : "Connect to scan"}</span>
        </div>
        <button className="hu-btn" onClick={() => go("codes")}>
          Open
        </button>
      </section>

      <section className="hu-tile pu-card pu-row-card">
        <div className="pu-grow">
          <span className="hu-label">Now playing</span>
          <span className="pu-card-title hu-ellipsis">{t ? trackTitle(t.name) : "No music loaded"}</span>
        </div>
        <button className="hu-btn primary" onClick={t ? player.playPause : () => go("media")}>
          {t ? (player.state.playing ? "Pause" : "Play") : "Add music"}
        </button>
      </section>

    </div>
  );
}

// ---------------------------------------------------------------- Phone + cards (no scrolling)

/** B's cards, condensed to fit under the phone area without scrolling. */
function HomeCards({ values, connected, b, player, go }: Shared) {
  const { settings: st } = useSettings();
  const alerts = useAlerts(b);
  const t = player.state.tracks[player.state.index];
  return (
    <section className="pu-cards" aria-label="Car">
      <button className="hu-tile pu-cards-speed" onClick={() => go("car")} aria-label="Open gauges">
        <SpeedReadout kmh={values["010D"]} units={st.units} style="digital" />
        <div className="pu-mini-stats">
          {stats(values, st.units).map((s) => (
            <div key={s.label}>
              <span className="hu-label">{s.label}</span>
              <span className="pu-mini-val">{s.value}</span>
            </div>
          ))}
        </div>
      </button>
      <div className="hu-tile pu-cards-car">
        <div className="pu-scene">
          <Scene b={b} speed={values["010D"]} />
        </div>
        {alerts.length > 0 && (
          <div className="pu-cards-alerts">
            {alerts.map((a) => (
              <span key={a.text} className={`hu-alert ${a.tone}`}>
                {a.text}
              </span>
            ))}
          </div>
        )}
      </div>
      <button className="hu-tile pu-cards-small" onClick={() => go("codes")}>
        <span className="hu-label">Trouble codes</span>
        <span className="pu-cards-line">{connected ? "Scan for codes" : "Connect to scan"}</span>
      </button>
      <button className="hu-tile pu-cards-small" onClick={t ? player.playPause : () => go("media")}>
        <span className="hu-label">{t ? (player.state.playing ? "Playing · tap to pause" : "Paused · tap to play") : "Music"}</span>
        <span className="pu-cards-line hu-ellipsis">{t ? trackTitle(t.name) : "Add music"}</span>
      </button>
    </section>
  );
}

// ---------------------------------------------------------------- C: phone on top

function Projection({ compact = false }: { compact?: boolean }) {
  const url = intentUrl(DEFAULT_PROJECTION_PACKAGE);
  const android = isAndroid();
  return (
    <section className={compact ? "pu-projection compact" : "pu-projection"}>
      <h2>Android Auto / CarPlay</h2>
      <p>
        Maps and music from the phone run in the head unit's own phone-link app. Many Android units can show it here in split screen, with this app below.
        That depends on the unit (guess until we know which one).
      </p>
      {android && url ? (
        <a className="hu-btn primary" href={url}>
          Open CarPlay / Android Auto
        </a>
      ) : (
        <button className="hu-btn primary" disabled>
          Open CarPlay / Android Auto
        </button>
      )}
      {!android && <p className="hu-note">Only works on an Android head unit. Set the app's name on the Phone screen.</p>}
    </section>
  );
}

function CarSummary({ values, b, go }: Shared) {
  const { settings: st } = useSettings();
  const alerts = useAlerts(b);
  const s = stats(values, st.units);
  return (
    <section className="pu-summary">
      <button className="pu-summary-speed" onClick={() => go("car")} aria-label="Open gauges">
        <SpeedReadout kmh={values["010D"]} units={st.units} style="digital" />
      </button>
      <div className="pu-scene pu-summary-car">
        <Scene b={b} speed={values["010D"]} />
      </div>
      <div className="pu-summary-facts">
        {alerts.length ? alerts.map((a) => <span key={a.text} className={`pu-fact ${a.tone}`}>{a.text}</span>) : <span className="pu-fact ok">No car warnings shown</span>}
        <span className="pu-fact">
          {s[2].label} {s[2].value} · {s[3].value}
        </span>
      </div>
    </section>
  );
}
