import { describe, expect, it } from "vitest";
import { pickShape } from "./InDash";

describe("in-dash screen shape", () => {
  it("auto follows the screen", () => {
    expect(pickShape("auto", 768, 1024)).toBe("portrait");
    expect(pickShape("auto", 1024, 600)).toBe("landscape");
    expect(pickShape("auto", 800, 800)).toBe("landscape");
  });
  it("a fixed choice wins", () => {
    expect(pickShape("portrait", 1280, 720)).toBe("portrait");
    expect(pickShape("landscape", 390, 844)).toBe("landscape");
  });
});
