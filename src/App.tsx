import { useState } from "react";
import { ConnectPanel } from "./components/ConnectPanel";
import { StatusBar } from "./components/StatusBar";
import { LiveDashboard } from "./dashboard/Dashboard";
import { AdapterConsole } from "./components/AdapterConsole";
import { useObd } from "./obd/ObdProvider";
import { HeadUnit } from "./headunit/HeadUnit";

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
import { TroubleCodesScreen } from "./dtc/TroubleCodesScreen";
import { ComfortControl } from "./comfort/ComfortControl";
import { CustomizePanel } from "./settings/CustomizePanel";
import { PhoneCarCard } from "./settings/PhoneCarCard";
import { useSettings } from "./settings/SettingsProvider";

type Tab = "live" | "codes" | "comfort" | "adapter" | "style";

/**
 * App shell. The gauge dashboard (src/dashboard/) and the trouble-code screen
 * (src/dtc/) plug into the "Live" and "Trouble codes" tabs.
 */
export function App() {
  const { snapshot, connection } = useObd();
  const [tab, setTab] = useState<Tab>("live");
  const connected = snapshot.state === "connected";
  const [headUnit, setHeadUnit] = useState(initialHeadUnit);
  const { settings } = useSettings();
  const toggleHeadUnit = (on: boolean) => {
    setHeadUnit(on);
    rememberHeadUnit(on);
  };

  if (headUnit) return <HeadUnit onExit={() => toggleHeadUnit(false)} />;

  return (
    <div className="app">
      <header className="top">
        <h1>Edge Reader</h1>
        <span className="sub">2009 Ford Edge SEL</span>
        <button className="small head-unit-toggle" onClick={() => toggleHeadUnit(true)}>
          In-dash screen mode
        </button>
      </header>

      {settings.showCarOnPhone && tab !== "style" && <PhoneCarCard />}
      <ConnectPanel />
      {connected && <StatusBar />}

      <nav className="tabs" role="tablist">
        {(
          [
            ["live", "Live data"],
            ["codes", "Trouble codes"],
            ["comfort", "Climate control (beta)"],
            ["adapter", "Adapter"],
            ["style", "Customize"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "tab active" : "tab"} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      <main>
        {tab === "live" && <LiveDashboard />}
        {tab === "codes" && (
          <TroubleCodesScreen sendCommand={connection && connected ? connection.sendCommand : undefined} />
        )}
        {tab === "comfort" && <ComfortControl />}
        {tab === "adapter" && <AdapterConsole />}
        {tab === "style" && <CustomizePanel compact />}
      </main>
    </div>
  );
}
