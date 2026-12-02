// Client-side downscaling before upload (owner request 2026-12-02).
import { describe, it, expect } from "vitest";
import { fitWithin, formatBytes, MAX_EDGE_PX } from "@/lib/image-size";

describe("fitWithin", () => {
  it("downscales a phone photo to 1600 px on the long edge", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200, scale: 1600 / 4032 });
    expect(fitWithin(3024, 4032)).toMatchObject({ width: 1200, height: 1600 });
  });
  it("never upscales small images", () => expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600, scale: 1 }));
  it("handles degenerate sizes", () => expect(fitWithin(0, 100)).toEqual({ width: 0, height: 0, scale: 1 }));
  it("uses 1600 px by default", () => expect(MAX_EDGE_PX).toBe(1600));
});

describe("formatBytes", () => {
  it.each([
    [512, "512 B"],
    [310 * 1024, "310 KB"],
    [3.2 * 1024 * 1024, "3.2 MB"],
  ])("%i -> %s", (n, s) => expect(formatBytes(n)).toBe(s));
});
