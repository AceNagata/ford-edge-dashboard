import { describe, expect, it } from "vitest";
import { cleanElmResponse, detectElmError, messagesForRequest, parseObdResponse } from "../src/obd/parse";
import { decodePid, decodeSupportedBitmap, PID_BY_ID, toDisplayUnits } from "../src/obd/pids";

describe("cleanElmResponse", () => {
  it("strips echo, prompt and SEARCHING", () => {
    expect(cleanElmResponse("010C\rSEARCHING...\r41 0C 1A F8\r\r>", "010C")).toBe("41 0C 1A F8");
  });
  it("keeps multiple ECU lines", () => {
    expect(cleanElmResponse("4100BE3FA813\r4100981800 00\r\r")).toBe("4100BE3FA813\n4100981800 00");
  });
});

describe("detectElmError", () => {
  it("recognises errors", () => {
    expect(detectElmError("NO DATA")).toBe("NO_DATA");
    expect(detectElmError("UNABLE TO CONNECT")).toBe("UNABLE_TO_CONNECT");
    expect(detectElmError("CAN ERROR")).toBe("CAN_ERROR");
    expect(detectElmError("?")).toBe("UNKNOWN_COMMAND");
    expect(detectElmError("")).toBe("NO_DATA");
  });
  it("does not flag data", () => {
    expect(detectElmError("410C1AF8")).toBeNull();
    expect(detectElmError("OK")).toBeNull();
  });
});

describe("parseObdResponse", () => {
  it("parses single frames with and without spaces", () => {
    expect(parseObdResponse("41 0C 1A F8")).toEqual([[0x41, 0x0c, 0x1a, 0xf8]]);
    expect(parseObdResponse("410C1AF8")).toEqual([[0x41, 0x0c, 0x1a, 0xf8]]);
  });
  it("reassembles multi-frame VIN and trims padding", () => {
    const text = "014\n0: 49 02 01 53 49 4D\n1: 55 4C 41 54 45 44 46\n2: 4F 52 44 45 44 47 45";
    const [msg] = parseObdResponse(text);
    expect(msg.length).toBe(0x14);
    expect(String.fromCharCode(...msg.slice(3))).toBe("SIMULATEDFORDEDGE");
  });
  it("handles a multi-frame next to a single frame", () => {
    const text = "00A\n0:430401710174\n1:03000300000000\n4300";
    expect(parseObdResponse(text)).toEqual([
      [0x43, 0x04, 0x01, 0x71, 0x01, 0x74, 0x03, 0x00, 0x03, 0x00],
      [0x43, 0x00],
    ]);
  });
  it("filters to the request", () => {
    const msgs = parseObdResponse("410C1AF8\n410D20");
    expect(messagesForRequest(msgs, "010C")).toEqual([[0x41, 0x0c, 0x1a, 0xf8]]);
  });
});

describe("pids", () => {
  it("decodes rpm, coolant and trims", () => {
    expect(decodePid(PID_BY_ID["010C"], [0x41, 0x0c, 0x1a, 0xf8])).toBe(1726);
    expect(decodePid(PID_BY_ID["0105"], [0x41, 0x05, 0x7b])).toBe(83);
    expect(decodePid(PID_BY_ID["0106"], [0x41, 0x06, 0x80])).toBe(0);
    expect(decodePid(PID_BY_ID["0142"], [0x41, 0x42, 0x37, 0xdc])).toBeCloseTo(14.3);
  });
  it("decodes supported bitmaps", () => {
    expect(decodeSupportedBitmap([0x41, 0x00, 0xbe, 0x1f, 0xa8, 0x13]).slice(0, 4)).toEqual(["0101", "0103", "0104", "0105"]);
    expect(decodeSupportedBitmap([0x41, 0x00, 0x00, 0x00, 0x00, 0x01])).toEqual(["0120"]);
  });
  it("converts to US units", () => {
    expect(toDisplayUnits(100, "°C", "us")).toEqual({ value: 212, unit: "°F" });
    expect(toDisplayUnits(100, "km/h", "us").value).toBeCloseTo(62.14, 1);
  });
});
