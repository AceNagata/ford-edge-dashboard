import { describe, expect, it } from "vitest";
import { consoleGuard } from "../src/components/consoleGuard";

describe("consoleGuard", () => {
  it("lets reads and adapter settings through", () => {
    for (const c of ["ATRV", "atdp", "010C", "01 0C", "03", "07", "0902", "221E1C", "STPR", "STI"]) expect(consoleGuard(c).ok, c).toBe(true);
  });
  it("refuses clears, writes, resets, unlocks and raw transmits", () => {
    for (const c of ["04", "14FFFFFF", "2E1234AA", "2F", "3101", "2701", "1101", "1003", "08", "34", "3B", "STPX h:7A0 d:01", "STMA", "hello", "0"]) expect(consoleGuard(c).ok, c).toBe(false);
  });
});
