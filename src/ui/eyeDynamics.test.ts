import { targetGlow, smoothGlow, gazeOffset } from "./eyeDynamics";

describe("targetGlow", () => {
  it("is dim when off", () => {
    expect(targetGlow("off", { mic: 1, out: 1 }, 0)).toBeLessThan(0.1);
  });

  it("reacts to the microphone while listening", () => {
    expect(targetGlow("listening", { mic: 0.08, out: 0 }, 0)).toBeGreaterThan(
      targetGlow("listening", { mic: 0, out: 0 }, 0),
    );
  });

  it("follows HAL's own voice while speaking, capped at 1", () => {
    expect(targetGlow("speaking", { mic: 0, out: 0.2 }, 0)).toBeGreaterThan(targetGlow("speaking", { mic: 0, out: 0 }, 0));
    expect(targetGlow("speaking", { mic: 0, out: 10 }, 0)).toBeLessThanOrEqual(1);
  });

  it("breathes slowly while thinking", () => {
    const values = [0, 250, 500, 750, 1000].map((t) => targetGlow("thinking", { mic: 0, out: 0 }, t));
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.1);
  });
});

describe("smoothGlow", () => {
  it("rises faster than it falls (attack/release)", () => {
    const up = smoothGlow(0, 1) - 0;
    const down = 1 - smoothGlow(1, 0);
    expect(up).toBeGreaterThan(down);
  });
});

describe("gazeOffset", () => {
  it("is centred for a centred face and bounded by the radius", () => {
    expect(gazeOffset({ x: 0.5, y: 0.5 }, 10)).toEqual({ x: 0, y: 0 });
    const far = gazeOffset({ x: 2, y: -1 }, 10);
    expect(Math.hypot(far.x, far.y)).toBeLessThanOrEqual(10.0001);
  });
});
