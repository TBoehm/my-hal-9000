import { meterBars } from "./levelMeter";

describe("meterBars", () => {
  it("returns flat, quiet bars for silence", () => {
    const { heights, speaking } = meterBars(0, 0.02, 7);
    expect(heights).toHaveLength(7);
    expect(heights.every((h) => h > 0 && h <= 0.15)).toBe(true);
    expect(speaking).toBe(false);
  });

  it("marks speech above the threshold and raises the bars, tallest in the middle", () => {
    const { heights, speaking } = meterBars(0.08, 0.02, 7);
    expect(speaking).toBe(true);
    expect(Math.max(...heights)).toBe(heights[3]);
    expect(heights[3]).toBeGreaterThan(0.8);
    expect(heights.every((h) => h <= 1)).toBe(true);
  });

  it("grows with the level", () => {
    const low = meterBars(0.01, 0.02, 5).heights[2]!;
    const high = meterBars(0.04, 0.02, 5).heights[2]!;
    expect(high).toBeGreaterThan(low);
  });
});
