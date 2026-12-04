import type { ReactElement } from "react";
/** Small stroke icons for the portrait layouts (24px grid, 1.75 stroke). */
const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export type PIconName = "minus" | "plus" | "seat" | "recirc" | "fan" | "exit" | "home" | "gauge" | "codes" | "music" | "phone" | "climate" | "wheel" | "style" | "car";

export function PIcon({ name, size = 24 }: { name: PIconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...P}>
      {PATHS[name]}
    </svg>
  );
}

const PATHS: Record<PIconName, ReactElement> = {
  minus: <path d="M5 12h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  seat: (
    <>
      <path d="M7 3v9a2 2 0 0 0 2 2h7l2 6" />
      <path d="M7 14l-1 6" />
      <path d="M12 4c-1 1.5 1 2.5 0 4M16 4c-1 1.5 1 2.5 0 4" />
    </>
  ),
  recirc: (
    <>
      <path d="M4 12a7 7 0 0 1 12-5l2 2" />
      <path d="M18 4v5h-5" />
      <path d="M20 12a7 7 0 0 1-12 5l-2-2" />
      <path d="M6 20v-5h5" />
    </>
  ),
  fan: (
    <>
      <circle cx="12" cy="12" r="1.5" />
      <path d="M12 10.5c0-4 1-7 4-7 2 0 2 3-1 5" />
      <path d="M13.3 12.8c3.5 2 5.5 4.3 4 7-1 1.6-3.6.3-4-3" />
      <path d="M10.7 12.8c-3.5 2-6.4 2.7-7.9.1-1-1.7 1.4-3.3 4.4-1.6" />
    </>
  ),
  exit: (
    <>
      <path d="M10 4H5v16h5" />
      <path d="M14 8l4 4-4 4M18 12H9" />
    </>
  ),
  home: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  gauge: (
    <>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="M12 17l4-5" />
    </>
  ),
  codes: (
    <>
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4M12 17v.01" />
    </>
  ),
  music: (
    <>
      <path d="M9 18V6l10-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M11 17h2" />
    </>
  ),
  climate: (
    <>
      <path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9" />
    </>
  ),
  wheel: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="2" />
      <path d="M4.5 10.5l5.5 1M19.5 10.5l-5.5 1M12 14v6" />
    </>
  ),
  style: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.2-1.7-.4-1 .3-2.3 1.5-2.3H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10z" />
      <circle cx="7.5" cy="11" r="1" />
      <circle cx="10.5" cy="7" r="1" />
      <circle cx="15" cy="7.5" r="1" />
    </>
  ),
  car: (
    <>
      <path d="M4 16v-4l2-5h12l2 5v4z" />
      <path d="M4 16v2h3v-2M17 16v2h3v-2M4 12h16" />
    </>
  ),
};
