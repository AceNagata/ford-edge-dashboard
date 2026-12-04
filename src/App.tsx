import { useRef, useState, type KeyboardEvent } from "react";
import { ConnectPanel } from "./components/ConnectPanel";
import { StatusBar } from "./components/StatusBar";
import { LiveDashboard } from "./dashboard/Dashboard";
import { AdapterConsole } from "./components/AdapterConsole";
import { useObd } from "./obd/ObdProvider";
import { HeadUnit } from "./headunit/HeadUnit";
import { TroubleCodesScreen } from "./dtc/TroubleCodesScreen";
import { ComfortControl } from "./comfort/ComfortControl";
import { CustomizePanel } from "./settings/CustomizePanel";
import { PhoneCarCard } from "./settings/PhoneCarCard";
import { useSettings } from "./settings/SettingsProvider";
import { connectionStatus } from "./components/connectionStatus";
import { Icon, type IconName } from "./components/Icon";

function initialHeadUnit(): boolean {
  if (new URLSearchParams(location.search).has("headunit")) return true;
  try {
    return localStorage.getItem("hu.on") === "1";
  } catch {
    return false;
  }
}

function rememberHeadUnit(on: boolean) {
  try {
    localStorage.setItem("hu.on", on ? "1" : "0");
  } catch {
    /* storage blocked */
  }
}

type Tab = "live" | "codes" | "comfort" | "adapter" | "style";

const TABS: { id: Tab; label: string; short: string; icon: IconName }[] = [
  { id: "live", label: "Live data", short: "Live", icon: "gauge" },
  { id: "codes", label: "Trouble codes", short: "Codes", icon: "engine" },
  { id: "comfort", label: "Climate (beta)", short: "Climate", icon: "climate" },
  { id: "adapter", label: "Adapter", short: "Adapter", icon: "obd" },
  { id: "style", label: "Customize", short: "Style", icon: "palette" },
];

function initialTab(): Tab {
  try {
    const t = localStorage.getItem("app.tab");
    if (TABS.some((x) => x.id === t)) return t as Tab;
  } catch {
    /* storage blocked */
  }
  return "live";
}

/**
 * Phone and laptop layout: app bar, connection card, one screen at a time.
 * Navigation sits at the bottom on phones (thumb reach) and on top on wider screens.
 */
export function App() {
  const { snapshot, connection, sim } = useObd();
  const [tab, setTabState] = useState<Tab>(initialTab);
  const connected = snapshot.state === "connected";
  const [headUnit, setHeadUnit] = useState(initialHeadUnit);
  const { settings } = useSettings();
  const status = connectionStatus(snapshot, !!sim);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const setTab = (t: Tab) => {
    setTabState(t);
    try {
      localStorage.setItem("app.tab", t);
    } catch {
      /* storage blocked */
    }
  };
  const toggleHeadUnit = (on: boolean) => {
    setHeadUnit(on);
    rememberHeadUnit(on);
  };

  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  const onTabKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + TABS.length) % TABS.length;
    setTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  if (headUnit) return <HeadUnit onExit={() => toggleHeadUnit(false)} />;

  return (
    <div className="app">
      <header className="appbar">
        <div className="brand">
          <h1>Edge Reader</h1>
          <span className="sub">2009 Ford Edge SEL</span>
        </div>
        <span className={`chip tone-${status.tone}`} role="status">
          <span className={`status-dot tone-${status.tone}`} aria-hidden />
          {status.label}
        </span>
        <button className="btn icon-btn" onClick={() => toggleHeadUnit(true)} title="Switch to the in-dash screen layout" aria-label="In-dash screen mode">
          <Icon name="dash" />
          <span className="icon-btn-label">In-dash mode</span>
        </button>
      </header>

      <nav className="tabs" role="tablist" aria-label="Screens">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            id={`tab-${t.id}`}
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="panel"
            tabIndex={tab === t.id ? 0 : -1}
            className={tab === t.id ? "tab active" : "tab"}
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => onTabKey(e, i)}
          >
            <Icon name={t.icon} />
            <span className="tab-long">{t.label}</span>
            <span className="tab-short">{t.short}</span>
          </button>
        ))}
      </nav>

      <main id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab} className="panel">
        {tab !== "style" && <ConnectPanel />}
        {tab === "live" && (
          <>
            {settings.showCarOnPhone && <PhoneCarCard />}
            {connected && <StatusBar onOpenCodes={() => setTab("codes")} />}
            <LiveDashboard />
          </>
        )}
        {tab === "codes" && <TroubleCodesScreen autoRead sendCommand={connection && connected && snapshot.info?.carResponding ? connection.sendCommand : undefined} />}
        {tab === "comfort" && <ComfortControl />}
        {tab === "adapter" && <AdapterConsole />}
        {tab === "style" && <CustomizePanel compact />}
      </main>
    </div>
  );
}
