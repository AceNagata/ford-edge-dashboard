import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ObdProvider } from "./obd/ObdProvider";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ObdProvider>
      <App />
    </ObdProvider>
  </StrictMode>,
);
