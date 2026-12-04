import { COMFORT_CATEGORIES, type LearnedAction } from "./types";
import { isBlockedId, MAX_FRAMES_PER_ACTION } from "./guard";

const KEY = "comfort.actions.v1";

/** Drop anything that wouldn't pass the guard anyway (e.g. a hand-edited import). */
export function sanitize(list: unknown): LearnedAction[] {
  if (!Array.isArray(list)) return [];
  return list.filter((a): a is LearnedAction => {
    if (!a || typeof a !== "object") return false;
    const x = a as LearnedAction;
    return (
      typeof x.id === "string" &&
      typeof x.label === "string" &&
      x.category in COMFORT_CATEGORIES &&
      (x.source === "simulator" || x.source === "car") &&
      Array.isArray(x.frames) &&
      x.frames.length > 0 &&
      x.frames.length <= MAX_FRAMES_PER_ACTION &&
      x.frames.every((f) => Number.isInteger(f.id) && !isBlockedId(f.id) && Array.isArray(f.data) && f.data.length <= 8 && f.data.every((b) => Number.isInteger(b) && b >= 0 && b <= 255))
    );
  });
}

export function loadActions(): LearnedAction[] {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
  } catch {
    return [];
  }
}

export function saveActions(list: LearnedAction[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage blocked: buttons last until the page is closed */
  }
}

/** Offer a file to save (learned buttons or a capture to send for decoding). */
export function downloadText(name: string, text: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
