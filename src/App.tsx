import { useState } from "react";
import { ConnectPanel } from "./components/ConnectPanel";
import { StatusBar } from "./components/StatusBar";
import { LiveDashboard } from "./dashboard/Dashboard";
import { AdapterConsole } from "./components/AdapterConsole";
import { useObd } from "./obd/ObdProvider";

type Tab = "live" | "codes" | "adapter";

/**
 * App shell. The gauge dashboard (src/dashboard/) and the trouble-code screen
 * (src/dtc/) plug into the "Live" and "Trouble codes" tabs.
 */
export function App() {
  const { snapshot } = useObd();
  const [tab, setTab] = useState<Tab>("live");
  const connected = snapshot.state === "connected";

  return (
    <div className="app">
      <header className="top">
        <h1>Edge Reader</h1>
        <span className="sub">2009 Ford Edge SEL</span>
      </header>

      <ConnectPanel />
      {connected && <StatusBar />}

      <nav className="tabs" role="tablist">
        {(
          [
            ["live", "Live data"],
            ["codes", "Trouble codes"],
            ["adapter", "Adapter"],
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
          <section className="card muted">
            <p>The trouble code reader with plain-English explanations is being built separately and will appear here.</p>
          </section>
        )}
        {tab === "adapter" && <AdapterConsole />}
      </main>
    </div>
  );
}
