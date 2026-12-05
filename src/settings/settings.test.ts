import { describe, expect, it } from "vitest";
import { DEFAULTS, loadSettings, resolveTheme, sanitize, saveSettings, speedIn, tempIn, textOn } from "./settings";

function memStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe("settings", () => {
  it("fills defaults and drops bad values", () => {
    expect(sanitize(undefined)).toEqual(DEFAULTS);
    const s = sanitize({ theme: "neon", paint: "red", accent: "#ABCDEF", gauge: "dial", autoRotate: "yes" });
    expect(s.theme).toBe("auto");
    expect(s.paint).toBe(DEFAULTS.paint);
    expect(s.accent).toBe("#abcdef");
    expect(s.gauge).toBe("dial");
    expect(s.autoRotate).toBe(false);
  });

  it("keeps the screen shape and tall layout choices", () => {
    expect(sanitize({ screenShape: "portrait", portraitLayout: "feed" })).toMatchObject({ screenShape: "portrait", portraitLayout: "feed" });
    expect(sanitize({ screenShape: "round", portraitLayout: "x" })).toMatchObject({ screenShape: "auto", portraitLayout: "phone-feed" });
  });

  it("round-trips through storage and shares units with the gauge dashboard", () => {
    const st = memStorage();
    saveSettings({ ...DEFAULTS, paint: "#8f1219", units: "metric" }, st);
    expect(st.m.get("dash.units")).toBe("metric");
    expect(loadSettings(st)).toMatchObject({ paint: "#8f1219", units: "metric" });
    st.setItem("dash.units", "us");
    expect(loadSettings(st).units).toBe("us");
  });

  it("survives corrupt storage", () => {
    expect(loadSettings(memStorage({ "ui.settings": "{not json" }))).toEqual(DEFAULTS);
  });

  it("resolves auto theme from the system", () => {
    expect(resolveTheme("auto", true)).toBe("dark");
    expect(resolveTheme("auto", false)).toBe("light");
    expect(resolveTheme("night", false)).toBe("night");
  });

  it("converts units and picks readable text", () => {
    expect(Math.round(speedIn(100, "us"))).toBe(62);
    expect(speedIn(100, "metric")).toBe(100);
    expect(tempIn(100, "us")).toBe(212);
    expect(textOn("#ffffff")).toBe("#0b1220");
    expect(textOn("#000000")).toBe("#ffffff");
  });
});
