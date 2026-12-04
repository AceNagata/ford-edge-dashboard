import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ObdProvider } from "./obd/ObdProvider";
import { SettingsProvider } from "./settings/SettingsProvider";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SettingsProvider>
      <ObdProvider>
        <App />
      </ObdProvider>
    </SettingsProvider>
  </StrictMode>,
);
