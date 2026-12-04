// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { actionForKey, isTypingTarget, WHEEL_ACTIONS, TEST_KEYS } from "./wheel";
import { nextIndex, stepVolume, trackTitle } from "./media";
import { intentUrl, isAndroid, isValidPackage } from "./projection";

describe("steering wheel keys", () => {
  it("maps Android media keys", () => {
    expect(actionForKey("MediaTrackNext")).toBe("next");
    expect(actionForKey("MediaTrackPrevious")).toBe("prev");
    expect(actionForKey("MediaPlayPause")).toBe("playPause");
    expect(actionForKey("AudioVolumeUp")).toBe("volUp");
  });
  it("maps laptop test keys, case-insensitive", () => {
    expect(actionForKey("K")).toBe("playPause");
    expect(actionForKey("s")).toBe("source");
    for (const w of WHEEL_ACTIONS) expect(actionForKey(TEST_KEYS[w.action]!)).toBe(w.action);
  });
  it("ignores other keys and typing in fields", () => {
    expect(actionForKey("Enter")).toBeNull();
    expect(isTypingTarget(document.createElement("input"))).toBe(true);
    expect(isTypingTarget(document.createElement("button"))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe("media player helpers", () => {
  it("wraps track index", () => {
    expect(nextIndex(2, 3, 1)).toBe(0);
    expect(nextIndex(0, 3, -1)).toBe(2);
    expect(nextIndex(0, 0, 1)).toBe(0);
  });
  it("clamps volume", () => {
    expect(stepVolume(0.98, 0.05)).toBe(1);
    expect(stepVolume(0.02, -0.05)).toBe(0);
    expect(stepVolume(0.5, 0.05)).toBe(0.55);
  });
  it("makes titles from file names", () => {
    expect(trackTitle("01_Hotel_California.mp3")).toBe("01 Hotel California");
  });
});

describe("phone projection launcher", () => {
  it("builds an Android intent link for a valid package only", () => {
    expect(intentUrl("com.zjinnova.zlink")).toContain("package=com.zjinnova.zlink;end");
    expect(intentUrl("not a package")).toBeNull();
    expect(intentUrl("com.x;S.browser_fallback_url=evil")).toBeNull();
    expect(isValidPackage(" com.google.android.projection.gearhead ")).toBe(true);
  });
  it("detects Android", () => {
    expect(isAndroid("Mozilla/5.0 (Linux; Android 12; T10)")).toBe(true);
    expect(isAndroid("Mozilla/5.0 (Macintosh)")).toBe(false);
  });
});

describe("bluetooth links", () => {
  it("uses the standard Android Bluetooth settings action", async () => {
    const m = await import("./projection");
    expect(m.BLUETOOTH_SETTINGS_URL).toContain("android.settings.BLUETOOTH_SETTINGS");
    expect(m.intentUrl(m.DEFAULT_BT_PHONE_PACKAGE)).toContain("package=com.syu.bt;end");
  });
});
