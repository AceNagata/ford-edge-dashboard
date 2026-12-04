import { useId, type ReactElement } from "react";

/**
 * The app's own icon set, drawn for this app on a 24×24 grid with 1.75px
 * rounded strokes, so every screen (phone layout and in-dash layout) uses the
 * same family instead of emoji or font symbols. Icons take the current text
 * colour. Solid shapes (play, signals) use fill so they read at a glance while
 * driving.
 */
export type IconName =
  | "gauge"
  | "engine"
  | "alert"
  | "fan"
  | "climate"
  | "obd"
  | "palette"
  | "home"
  | "music"
  | "phone"
  | "wheel"
  | "exit"
  | "dash"
  | "bluetooth"
  | "play"
  | "pause"
  | "prev"
  | "next"
  | "volUp"
  | "volDown"
  | "mute"
  | "mic"
  | "source"
  | "signalLeft"
  | "signalRight"
  | "close"
  | "plus"
  | "key"
  | "check"
  | "battery"
  | "refresh";

const solid = { fill: "currentColor", stroke: "none" } as const;

const speaker = <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z" />;

/** Swept, solid fan blade (the climate panel's fan symbol), rotated three times. */
const blade = <path d="M12 12C9.9 10.1 9.4 6.6 11.4 4.3c1.7-1.1 4-.4 4.4 1.5.5 2.2-1.4 4.6-3.8 6.2z" />;

const ICONS: Record<IconName, ReactElement> = {
  // Speedometer: the Live data screen.
  gauge: (
    <>
      <path d="M4.2 17.5a8.6 8.6 0 1 1 15.6 0" />
      <path d="M12 6.4v1.4M6.6 8.9l1 1M17.4 8.9l-1 1M4.9 13.4h1.4M17.7 13.4h1.4" />
      <path d="M12 15l3.6-4.4" />
      <circle cx="12" cy="15" r="1.6" {...solid} />
    </>
  ),
  // Check-engine-light engine outline: the Trouble codes screen.
  engine: (
    <>
      <path d="M8 6.5h5M10.5 6.5v2.5" />
      <path d="M5.5 9h8.5l2 2h1.5v-1.5H20V17h-2.5v-1.5H16l-2 2.5H8.5L5.5 15z" />
      <path d="M3 10.5v5.5M3 13.2h2.5" />
    </>
  ),
  alert: (
    <>
      <path d="M10.3 4.3L2.7 17.6A2 2 0 0 0 4.4 20.6h15.2a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z" />
      <path d="M12 9.5v4.5" />
      <circle cx="12" cy="17" r="1.1" {...solid} />
    </>
  ),
  // Filled in by FanShape below (it needs a mask for the hub ring).
  fan: <></>,
  // Climate: a four-blade fan blowing air (the Climate screen).
  climate: (
    <>
      <g transform="translate(-3 0) scale(.75) translate(4 4)">
        {[0, 90, 180, 270].map((a) => (
          <path key={a} transform={`rotate(${a} 12 12)`} d="M12 12c-.3-3.4.8-6.6 3.3-7.3 2.1-.6 3.4 1.4 2.3 3.2-1 1.8-3.2 3.3-5.6 4.1z" />
        ))}
      </g>
      <path d="M16.5 8.5c1.5 0 1.5-1.5 3-1.5s1.5 1.5 3 1.5M16.5 12c1.5 0 1.5-1.5 3-1.5s1.5 1.5 3 1.5M16.5 15.5c1.5 0 1.5-1.5 3-1.5s1.5 1.5 3 1.5" />
    </>
  ),
  // The car's OBD-II port: a D-shaped socket with two rows of pins.
  obd: (
    <>
      <path d="M3.5 7.5h17a.8.8 0 0 1 .8 1l-1.9 7.3a1.5 1.5 0 0 1-1.4 1.1H6a1.5 1.5 0 0 1-1.4-1.1L2.7 8.5a.8.8 0 0 1 .8-1z" />
      {[6.6, 9.4, 12.2, 15, 17.8].map((x) => (
        <circle key={`a${x}`} cx={x - 0.2} cy="10.6" r=".95" {...solid} />
      ))}
      {[7.4, 10.2, 13.8, 16.6].map((x) => (
        <circle key={`b${x}`} cx={x} cy="13.8" r=".95" {...solid} />
      ))}
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-1 1.5-2.1-.5-1.1.3-2.4 1.5-2.4H17a4 4 0 0 0 4-4C21 7 17 3 12 3z" />
      <circle cx="7.5" cy="11.5" r="1.25" {...solid} />
      <circle cx="9.5" cy="7.3" r="1.25" {...solid} />
      <circle cx="14.5" cy="7.3" r="1.25" {...solid} />
      <circle cx="17.2" cy="11" r="1.25" {...solid} />
    </>
  ),
  home: (
    <>
      <path d="M3.5 11L12 4l8.5 7" />
      <path d="M5.5 9.6V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.6" />
      <path d="M10 20v-5.5h4V20" />
    </>
  ),
  music: (
    <>
      <path d="M9 17.5V5.8l10-2.3v11.8" />
      <path d="M9 9.2l10-2.3" />
      <circle cx="6.6" cy="17.5" r="2.4" />
      <circle cx="16.6" cy="15.3" r="2.4" />
    </>
  ),
  phone: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.2" />
      <path d="M10.5 18.5h3" />
    </>
  ),
  // Steering wheel seen from the seat: rim, hub, and the two button pads on the
  // side spokes where the audio and cruise switches sit.
  wheel: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.4" />
      <rect x="3.3" y="10.4" width="5.6" height="3.4" rx="1.3" {...solid} />
      <rect x="15.1" y="10.4" width="5.6" height="3.4" rx="1.3" {...solid} />
      <path d="M12 14.4V21" />
    </>
  ),
  exit: (
    <>
      <path d="M10 4H5.5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1H10" />
      <path d="M15 8l4 4-4 4M19 12H9.5" />
    </>
  ),
  // In-dash layout: a wide screen holding the big home-screen tiles.
  dash: (
    <>
      <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" />
      <rect x="5.4" y="7.4" width="5.9" height="4.1" rx="1" {...solid} />
      <rect x="12.7" y="7.4" width="5.9" height="4.1" rx="1" {...solid} />
      <rect x="5.4" y="12.5" width="5.9" height="4.1" rx="1" {...solid} />
      <rect x="12.7" y="12.5" width="5.9" height="4.1" rx="1" {...solid} />
    </>
  ),
  bluetooth: <path d="M7 7.5l10 9-5 4.5V3l5 4.5-10 9" />,
  play: <path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5A.8.8 0 0 0 8 5.2z" {...solid} />,
  pause: (
    <>
      <rect x="6.5" y="5" width="4" height="14" rx="1" {...solid} />
      <rect x="13.5" y="5" width="4" height="14" rx="1" {...solid} />
    </>
  ),
  prev: (
    <>
      <path d="M18 6.2v11.6a.8.8 0 0 1-1.2.7l-8.6-5.8a.8.8 0 0 1 0-1.4l8.6-5.8a.8.8 0 0 1 1.2.7z" {...solid} />
      <rect x="5.5" y="5.5" width="2.2" height="13" rx="1" {...solid} />
    </>
  ),
  next: (
    <>
      <path d="M6 6.2v11.6a.8.8 0 0 0 1.2.7l8.6-5.8a.8.8 0 0 0 0-1.4L7.2 5.5A.8.8 0 0 0 6 6.2z" {...solid} />
      <rect x="16.3" y="5.5" width="2.2" height="13" rx="1" {...solid} />
    </>
  ),
  volUp: (
    <>
      {speaker}
      <path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.3 6.6a7.6 7.6 0 0 1 0 10.8" />
    </>
  ),
  volDown: (
    <>
      {speaker}
      <path d="M15.5 9.2a4 4 0 0 1 0 5.6" />
    </>
  ),
  mute: (
    <>
      {speaker}
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6" />
    </>
  ),
  source: (
    <>
      <path d="M4 8h14M14.5 4.5L18 8l-3.5 3.5" />
      <path d="M20 16H6M9.5 12.5L6 16l3.5 3.5" />
    </>
  ),
  // Turn-signal arrows, shaped like the cluster's indicator lamps.
  signalLeft: <path d="M2.6 12.6l7.6 6.9a.8.8 0 0 0 1.3-.6V15h8.7a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1h-8.7V5.1a.8.8 0 0 0-1.3-.6l-7.6 6.9a.8.8 0 0 0 0 1.2z" {...solid} />,
  signalRight: <path d="M21.4 12.6l-7.6 6.9a.8.8 0 0 1-1.3-.6V15H3.8a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h8.7V5.1a.8.8 0 0 1 1.3-.6l7.6 6.9a.8.8 0 0 1 0 1.2z" {...solid} />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  plus: <path d="M12 5v14M5 12h14" />,
  key: (
    <>
      <circle cx="7.5" cy="15.5" r="3.8" />
      <path d="M10.3 12.8L20 3M16.6 6.4l2.3 2.3M14.2 8.8l1.8 1.8" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  battery: (
    <>
      <rect x="3" y="7.5" width="18" height="12" rx="1.6" />
      <path d="M6.5 7.5V5.5h3v2M14.5 7.5V5.5h3v2" />
      <path d="M6.3 13.5h3.4M8 11.8v3.4M14.3 13.5h3.4" />
    </>
  ),
  refresh: (
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.5v4.2h-4.2" />
    </>
  ),
};

export const ICON_NAMES = Object.keys(ICONS) as IconName[];

export function Icon({ name, size = 22, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={className ? `icon ${className}` : "icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {name === "fan" ? <FanShape /> : ICONS[name]}
    </svg>
  );
}

/** Three solid blades with a ring cut out around the hub, and a hub dot. */
function FanShape() {
  const id = useId();
  return (
    <>
      <mask id={id}>
        <rect width="24" height="24" fill="#fff" />
        <circle cx="12" cy="12" r="2.3" fill="#000" />
      </mask>
      <g mask={`url(#${id})`} {...solid}>
        {blade}
        <g transform="rotate(120 12 12)">{blade}</g>
        <g transform="rotate(240 12 12)">{blade}</g>
      </g>
      <circle cx="12" cy="12" r="1.1" {...solid} />
    </>
  );
}
