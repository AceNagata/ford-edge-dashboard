import { describe, expect, it } from "vitest";
import { isLow, lowTires, openDoors, simulateBody, LOW_PSI, UNKNOWN_BODY } from "./body";

describe("body status", () => {
  it("flags tires under the TPMS threshold only", () => {
    expect(LOW_PSI).toBe(26);
    expect(isLow(24)).toBe(true);
    expect(isLow(26)).toBe(false);
    expect(isLow(null)).toBe(false);
  });
  it("simulates the driver door while parked and a low rear-left tire", () => {
    const b = simulateBody(4);
    expect(openDoors(b)).toEqual(["fl"]);
    expect(lowTires(b)).toEqual(["rl"]);
    expect(lowTires(simulateBody(4, false))).toEqual([]);
  });
  it("flashes the left signal when pulling away and the right when slowing", () => {
    const left = [10, 10.4, 10.8, 11.2].map((t) => simulateBody(t).blinker.left);
    expect(left).toContain(true);
    expect(left).toContain(false);
    expect([73, 73.4].some((t) => simulateBody(t).blinker.right)).toBe(true);
    expect(simulateBody(40).blinker).toEqual({ left: false, right: false });
  });
  it("knows nothing about the real car yet", () => {
    expect(openDoors(UNKNOWN_BODY)).toEqual([]);
    expect(lowTires(UNKNOWN_BODY)).toEqual([]);
  });
});
