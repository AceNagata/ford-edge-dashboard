import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULTS, loadSettings, resolveTheme, sanitize, saveSettings, textOn, type ResolvedTheme, type Settings } from "./settings";

interface SettingsApi {
  settings: Settings;
  /** The theme actually showing (auto resolved against the system setting). */
  theme: ResolvedTheme;
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
}

const Ctx = createContext<SettingsApi | null>(null);

function usePrefersDark(): boolean {
  const q = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
  const [dark, setDark] = useState(() => q?.matches ?? true);
  useEffect(() => {
    if (!q) return;
    const on = () => setDark(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, [q]);
  return dark;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const prefersDark = usePrefersDark();
  const theme = resolveTheme(settings.theme, prefersDark);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = sanitize({ ...s, ...patch });
      saveSettings(next);
      return next;
    });
  }, []);
  const reset = useCallback(() => {
    saveSettings(DEFAULTS);
    setSettings(DEFAULTS);
  }, []);

  // Theme and accent go on <html> so every screen (and the in-dash layout) picks them up.
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.theme = theme;
    // The default accent lets each theme use its own shade (night gets a dim amber).
    if (settings.accent === DEFAULTS.accent) {
      el.style.removeProperty("--user-accent");
      el.style.removeProperty("--user-accent-text");
    } else {
      el.style.setProperty("--user-accent", settings.accent);
      el.style.setProperty("--user-accent-text", textOn(settings.accent));
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#f4f5f7" : theme === "night" ? "#000000" : "#111418");
  }, [theme, settings.accent]);

  const api = useMemo(() => ({ settings, theme, update, reset }), [settings, theme, update, reset]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useSettings(): SettingsApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSettings needs <SettingsProvider>");
  return v;
}
