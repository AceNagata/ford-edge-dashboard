/**
 * Look-and-feel choices, saved in this browser (localStorage) between visits.
 * Nothing here talks to the car.
 */

export type ThemeMode = "auto" | "light" | "dark" | "night";
export type ResolvedTheme = "light" | "dark" | "night";
export type CameraView = "front34" | "side" | "rear34" | "front" | "top";
export type GaugeStyle = "digital" | "dial" | "bar";
export type Units = "us" | "metric";
export type Quality = "saver" | "balanced" | "high";
export type CarSide = "left" | "right";
export type CarSize = "large" | "balanced";
/** In-dash screen shape. Auto picks portrait when the screen is taller than it is wide. */
export type ScreenShape = "auto" | "landscape" | "portrait";
/** Portrait in-dash layouts: phone area over scrolling cards (default), car on top, scrolling cards, or phone on top. */
export type PortraitLayout = "phone-feed" | "car-top" | "feed" | "phone-top";

export interface Settings {
  theme: ThemeMode;
  /** Accent colour, #rrggbb. */
  accent: string;
  /** Car paint, #rrggbb. */
  paint: string;
  camera: CameraView;
  autoRotate: boolean;
  showRoad: boolean;
  quality: Quality;
  gauge: GaugeStyle;
  units: Units;
  /** In-dash layout: which side of the home screen the car sits on. */
  carSide: CarSide;
  carSize: CarSize;
  /** Phone/laptop layout: show the 3D car above the tabs. */
  showCarOnPhone: boolean;
  screenShape: ScreenShape;
  portraitLayout: PortraitLayout;
}

export const PAINTS: { name: string; hex: string }[] = [
  { name: "Midnight blue", hex: "#1c2b47" },
  { name: "Black", hex: "#0c0d10" },
  { name: "White", hex: "#e8e9eb" },
  { name: "Silver", hex: "#a9afb6" },
  { name: "Grey", hex: "#545a62" },
  { name: "Red", hex: "#8f1219" },
  { name: "Burgundy", hex: "#4b0f1a" },
  { name: "Blue", hex: "#21508f" },
  { name: "Green", hex: "#2a4231" },
  { name: "Sand", hex: "#a38d63" },
];

export const ACCENTS: { name: string; hex: string }[] = [
  { name: "Blue", hex: "#4d8cff" },
  { name: "Teal", hex: "#1fbfae" },
  { name: "Green", hex: "#3dbb6a" },
  { name: "Amber", hex: "#f0a43a" },
  { name: "Red", hex: "#ff5a4e" },
  { name: "Purple", hex: "#a07bff" },
  { name: "Pink", hex: "#ff6fae" },
];

export const CAMERA_VIEWS: { id: CameraView; label: string }[] = [
  { id: "front34", label: "Front ¾" },
  { id: "side", label: "Side" },
  { id: "rear34", label: "Rear ¾" },
  { id: "front", label: "Front" },
  { id: "top", label: "Top" },
];

export const DEFAULTS: Settings = {
  theme: "auto",
  accent: ACCENTS[0].hex,
  paint: PAINTS[0].hex,
  camera: "front34",
  autoRotate: false,
  showRoad: true,
  quality: "balanced",
  gauge: "digital",
  units: "us",
  carSide: "left",
  carSize: "balanced",
  showCarOnPhone: true,
  screenShape: "auto",
  portraitLayout: "phone-feed",
};

const KEY = "ui.settings";
/** The gauge dashboard already saves its units here; share it so both agree. */
const UNITS_KEY = "dash.units";

const HEX = /^#[0-9a-f]{6}$/i;
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const hex = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : d);

/** Fills in defaults and drops anything malformed (old versions, hand edits). */
export function sanitize(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    theme: oneOf(r.theme, ["auto", "light", "dark", "night"], DEFAULTS.theme),
    accent: hex(r.accent, DEFAULTS.accent),
    paint: hex(r.paint, DEFAULTS.paint),
    camera: oneOf(r.camera, ["front34", "side", "rear34", "front", "top"], DEFAULTS.camera),
    autoRotate: bool(r.autoRotate, DEFAULTS.autoRotate),
    showRoad: bool(r.showRoad, DEFAULTS.showRoad),
    quality: oneOf(r.quality, ["saver", "balanced", "high"], DEFAULTS.quality),
    gauge: oneOf(r.gauge, ["digital", "dial", "bar"], DEFAULTS.gauge),
    units: oneOf(r.units, ["us", "metric"], DEFAULTS.units),
    carSide: oneOf(r.carSide, ["left", "right"], DEFAULTS.carSide),
    carSize: oneOf(r.carSize, ["large", "balanced"], DEFAULTS.carSize),
    showCarOnPhone: bool(r.showCarOnPhone, DEFAULTS.showCarOnPhone),
    screenShape: oneOf(r.screenShape, ["auto", "landscape", "portrait"], DEFAULTS.screenShape),
    portraitLayout: oneOf(r.portraitLayout, ["phone-feed", "car-top", "feed", "phone-top"], DEFAULTS.portraitLayout),
  };
}

export function loadSettings(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): Settings {
  let raw: unknown = {};
  try {
    const s = storage?.getItem(KEY);
    if (s) raw = JSON.parse(s);
  } catch {
    /* corrupt or blocked: defaults */
  }
  const units = storage?.getItem(UNITS_KEY);
  return sanitize({ ...(raw as object), ...(units ? { units } : {}) });
}

export function saveSettings(s: Settings, storage: Pick<Storage, "setItem"> | undefined = safeStorage()) {
  try {
    storage?.setItem(KEY, JSON.stringify(s));
    storage?.setItem(UNITS_KEY, s.units);
  } catch {
    /* storage full or blocked: settings last for this visit only */
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): ResolvedTheme {
  if (mode === "auto") return prefersDark ? "dark" : "light";
  return mode;
}

/** Black or white text, whichever reads better on `bg`. */
export function textOn(bg: string): string {
  const n = parseInt(bg.slice(1), 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? "#0b1220" : "#ffffff";
}

// ---------------------------------------------------------------- units

export function speedIn(kmh: number, units: Units): number {
  return units === "us" ? kmh * 0.621371 : kmh;
}
export const speedUnit = (u: Units) => (u === "us" ? "mph" : "km/h");
export function tempIn(c: number, units: Units): number {
  return units === "us" ? (c * 9) / 5 + 32 : c;
}
export const tempUnit = (u: Units) => (u === "us" ? "°F" : "°C");
/** Top of the speed gauge scale. */
export const speedMax = (u: Units) => (u === "us" ? 120 : 200);
