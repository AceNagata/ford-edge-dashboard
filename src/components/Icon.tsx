/**
 * One small icon set for the whole app (phone layout and in-dash layout), so
 * screens don't mix emoji and text glyphs. 24×24, drawn with the current text
 * colour.
 */
export type IconName =
  | "gauge"
  | "alert"
  | "fan"
  | "terminal"
  | "brush"
  | "home"
  | "music"
  | "phone"
  | "wheel"
  | "exit"
  | "dash"
  | "bluetooth"
  | "play"
  | "refresh"
  | "check"
  | "car"
  | "key"
  | "plug";

const PATHS: Record<IconName, string> = {
  gauge: "M4 17a8 8 0 1 1 16 0 M12 17l4-5 M7.5 12.5l-1-1 M12 9V8 M16.5 12.5l1-1",
  alert: "M12 3l9.5 16.5h-19z M12 10v4 M12 17h.01",
  fan: "M12 12c0-4 1-8 4-8s3 4-4 8z M12 12c4 0 8 1 8 4s-4 3-8-4z M12 12c0 4-1 8-4 8s-3-4 4-8z M12 12c-4 0-8-1-8-4s4-3 8 4z",
  terminal: "M4 5h16v14H4z M7 10l3 2-3 2 M12 15h5",
  brush: "M14.5 4.5l5 5L11 18H6v-5z M12.5 6.5l5 5",
  home: "M4 11l8-7 8 7 M6 9.5V20h12V9.5 M10 20v-5h4v5",
  music: "M9 18V6l11-2v12 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  phone: "M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z M11 18h2",
  wheel: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M3.5 11h6.5 M14 11h6.5 M12 14v7",
  exit: "M14 4h5v16h-5 M10 8l-4 4 4 4 M6 12h10",
  dash: "M3 5h18v14H3z M3 15h18 M8 19v-4 M16 19v-4",
  bluetooth: "M7 7l10 10-5 4V3l5 4L7 17",
  play: "M7 4l13 8-13 8z",
  refresh: "M20 11a8 8 0 0 0-14.7-3.5 M4 4v4h4 M4 13a8 8 0 0 0 14.7 3.5 M20 20v-4h-4",
  check: "M4 12.5l5 5L20 6.5",
  car: "M3 16v-4l2.5-5h13l2.5 5v4z M3 16v2h3v-2 M18 16v2h3v-2 M7 13h.01 M17 13h.01 M5.5 12h13",
  key: "M15 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M10.5 13.5L3 21 M6 18l2 2 M8.5 15.5l2 2",
  plug: "M9 2v5 M15 2v5 M6 7h12v4a6 6 0 0 1-12 0z M12 17v5",
};

export function Icon({ name, size = 22, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={className ? `icon ${className}` : "icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
