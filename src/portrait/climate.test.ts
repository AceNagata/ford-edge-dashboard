import { describe, expect, it } from "vitest";
import { DEFAULT_CLIMATE, MAX_C, linkedAction, passengerTemp, press, sanitizeClimate, showTemp } from "./climate";
import type { LearnedAction } from "../comfort/types";

describe("climate strip", () => {
  it("seat heat cycles high, low, off like the car", () => {
    let s = DEFAULT_CLIMATE;
    s = press(s, "driver-seat", "us");
    expect(s.driverSeat).toBe(1);
    s = press(s, "driver-seat", "us");
    expect(s.driverSeat).toBe(2);
    s = press(s, "driver-seat", "us");
    expect(s.driverSeat).toBe(0);
    expect(s.passengerSeat).toBe(0);
  });

  it("passenger follows the driver until DUAL is on", () => {
    let s = press(DEFAULT_CLIMATE, "driver-warmer", "metric");
    expect(passengerTemp(s)).toBe(22);
    s = press(s, "passenger-cooler", "metric");
    expect(s.dual).toBe(true);
    expect(passengerTemp(s)).toBe(21.5);
    s = press(s, "driver-warmer", "metric");
    expect(passengerTemp(s)).toBe(21.5);
    s = press(s, "dual", "metric");
    expect(s.dual).toBe(false);
    expect(passengerTemp(s)).toBe(s.driverC);
  });

  it("steps 1 °F or 0.5 °C and stops at the top of the range", () => {
    expect(showTemp(press(DEFAULT_CLIMATE, "driver-warmer", "us").driverC, "us")).toBe("72°");
    let s = DEFAULT_CLIMATE;
    for (let i = 0; i < 60; i++) s = press(s, "driver-warmer", "metric");
    expect(s.driverC).toBe(MAX_C);
  });

  it("fan buttons leave AUTO, AUTO goes back", () => {
    let s = press(DEFAULT_CLIMATE, "fan-up", "us");
    expect(s.auto).toBe(false);
    s = press(s, "fan-up", "us");
    expect(s.fan).toBe(4);
    s = press(s, "auto", "us");
    expect(s.auto).toBe(true);
  });

  it("restores saved settings but never a seat heater left on", () => {
    const s = sanitizeClimate({ driverC: 99, dual: true, fan: 12, driverSeat: 1, passengerSeat: 2 });
    expect(s.driverC).toBe(MAX_C);
    expect(s.dual).toBe(true);
    expect(s.fan).toBe(7);
    expect(s.driverSeat).toBe(0);
    expect(s.passengerSeat).toBe(0);
  });

  it("finds a learned button by name, only from the right source", () => {
    const a: LearnedAction = { id: "x", category: "climate", label: " driver WARMER ", frames: [{ id: 0x351, data: [1] }], source: "car", confirmed: true, learnedAt: 0 };
    expect(linkedAction([a], "driver-warmer", "car")).toBe(a);
    expect(linkedAction([a], "driver-warmer", "simulator")).toBeUndefined();
    expect(linkedAction([a], "driver-cooler", "car")).toBeUndefined();
  });
});
