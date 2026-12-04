/**
 * Apple CarPlay and Android Auto.
 *
 * Neither can run inside a web page: Apple and Google only license them to
 * head unit makers. On an aftermarket Android head unit they run in the unit's
 * own app (ZLink, TLink, CarlinkKit and others, depending on the maker). The
 * best this app can do is open that app with one tap, using an Android
 * "intent" link that Chrome understands.
 *
 * The package name differs per head unit. The default below is a guess; the
 * user can change it in the Phone screen once we know the unit.
 */

export const DEFAULT_PROJECTION_PACKAGE = "com.zjinnova.zlink"; // guess: ZLink, common on Chinese Android units

const PACKAGE_RE = /^[a-zA-Z]\w*(\.[a-zA-Z]\w*)+$/;

export function isValidPackage(pkg: string): boolean {
  return PACKAGE_RE.test(pkg.trim());
}

/** Chrome on Android opens an installed app from an intent: link. */
export function intentUrl(pkg: string): string | null {
  const p = pkg.trim();
  if (!isValidPackage(p)) return null;
  return `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${p};end`;
}

export function isAndroid(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  return /Android/i.test(ua);
}

/**
 * Bluetooth phone calls and music.
 *
 * A web page can't be a Bluetooth speaker or hands-free kit: Web Bluetooth only
 * talks to low-energy gadgets (like our OBD adapter), not the classic profiles
 * phones use for calls (HFP) and music (A2DP). The head unit's own Bluetooth
 * does that. These links just open the right Android screens.
 */

/** Standard Android Bluetooth settings screen, for pairing a phone. Works on any Android. */
export const BLUETOOTH_SETTINGS_URL = "intent:#Intent;action=android.settings.BLUETOOTH_SETTINGS;end";

/** Opens the default dialer/phone app. On head units this is usually the Bluetooth phone app (guess). */
export const DIALER_URL = "tel:";

/** Default package names for the unit's Bluetooth apps. Guesses for FYT-based units; editable in the app. */
export const DEFAULT_BT_PHONE_PACKAGE = "com.syu.bt";
export const DEFAULT_BT_MUSIC_PACKAGE = "com.syu.bt";
