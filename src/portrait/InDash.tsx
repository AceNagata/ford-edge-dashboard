import { useEffect, useState } from "react";
import { HeadUnit } from "../headunit/HeadUnit";
import { useSettings } from "../settings/SettingsProvider";
import { PortraitUnit } from "./PortraitUnit";
import type { ScreenShape } from "../settings/settings";

/** Tall when the screen is taller than it is wide. */
export function isTall(width: number, height: number): boolean {
  return height > width;
}

export function pickShape(shape: ScreenShape, width: number, height: number): "landscape" | "portrait" {
  if (shape === "auto") return isTall(width, height) ? "portrait" : "landscape";
  return shape;
}

function useWindowSize() {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
}

/** In-dash mode: the wide (landscape) or tall (portrait) layout, per Customize. */
export function InDash({ onExit }: { onExit: () => void }) {
  const { settings } = useSettings();
  const { w, h } = useWindowSize();
  return pickShape(settings.screenShape, w, h) === "portrait" ? <PortraitUnit layout={settings.portraitLayout} onExit={onExit} /> : <HeadUnit onExit={onExit} />;
}
