/**
 * Steering wheel buttons.
 *
 * The app never talks to the steering wheel directly. On an aftermarket
 * Android head unit, the wheel buttons reach the unit through its CAN box or a
 * steering-wheel-control adapter (e.g. Axxess ASWC-1). The unit's "steering
 * wheel learning" screen maps each button to an Android media key, and Chrome
 * hands those to the page as keyboard events or Media Session actions.
 * This file turns either of those into one of our actions.
 */

export type WheelAction = "volUp" | "volDown" | "mute" | "next" | "prev" | "playPause" | "source" | "voice";

export const WHEEL_ACTIONS: { action: WheelAction; label: string; wheel: string }[] = [
  // Which physical button exists on the 2009 Edge wheel is a guess from photos
  // of SEL wheels (right spoke: VOL +/-, SEEK, MEDIA; left spoke: SYNC phone/voice
  // only if the car has SYNC). Check against the real car.
  { action: "volUp", label: "Volume up", wheel: "VOL +" },
  { action: "volDown", label: "Volume down", wheel: "VOL −" },
  { action: "next", label: "Next track", wheel: "SEEK up" },
  { action: "prev", label: "Previous track", wheel: "SEEK down" },
  { action: "source", label: "Switch screen / source", wheel: "MEDIA" },
  { action: "playPause", label: "Play / pause", wheel: "MEDIA (hold)" },
  { action: "mute", label: "Mute", wheel: "(learned)" },
  { action: "voice", label: "Phone / voice", wheel: "SYNC voice" },
];

/**
 * KeyboardEvent.key values Android sends for media keys, plus a few plain keys
 * so the mapping can be tried on a laptop.
 */
const KEY_MAP: Record<string, WheelAction> = {
  AudioVolumeUp: "volUp",
  AudioVolumeDown: "volDown",
  AudioVolumeMute: "mute",
  MediaTrackNext: "next",
  MediaTrackPrevious: "prev",
  MediaPlayPause: "playPause",
  MediaPlay: "playPause",
  MediaPause: "playPause",
  LaunchMediaPlayer: "source",
  MediaSelect: "source",
  LaunchAssistant: "voice",
  // Laptop test keys
  "=": "volUp",
  "+": "volUp",
  "-": "volDown",
  ".": "next",
  ",": "prev",
  k: "playPause",
  m: "mute",
  s: "source",
  v: "voice",
};

/** Laptop keys shown in the Wheel screen's test hint. */
export const TEST_KEYS: Partial<Record<WheelAction, string>> = {
  volUp: "=",
  volDown: "-",
  next: ".",
  prev: ",",
  playPause: "K",
  mute: "M",
  source: "S",
  voice: "V",
};

export function actionForKey(key: string): WheelAction | null {
  return KEY_MAP[key] ?? KEY_MAP[key.toLowerCase()] ?? null;
}

/** Media Session action names -> our actions. */
export const MEDIA_SESSION_MAP: [MediaSessionAction, WheelAction][] = [
  ["play", "playPause"],
  ["pause", "playPause"],
  ["nexttrack", "next"],
  ["previoustrack", "prev"],
];

/** Should a key press be ignored because the user is typing in a field? */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).tagName !== "string") return false;
  const el = target as HTMLElement;
  const tag = el.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable === true;
}
