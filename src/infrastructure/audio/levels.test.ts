import { rms, sensitivityToThreshold } from "./levels";

describe("rms", () => {
  it("is 0 for silence and 1 for a full-scale square wave", () => {
    expect(rms(new Float32Array(128))).toBe(0);
    expect(rms(Float32Array.from({ length: 128 }, (_, i) => (i % 2 ? 1 : -1)))).toBeCloseTo(1);
  });
});

describe("sensitivityToThreshold", () => {
  it("maps higher sensitivity to a lower threshold", () => {
    expect(sensitivityToThreshold(1)).toBeLessThan(sensitivityToThreshold(0));
    expect(sensitivityToThreshold(0.5)).toBeGreaterThan(0.005);
  });
});
