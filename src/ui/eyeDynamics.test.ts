import { targetGlow, smoothGlow, gazeOffset, targetPupil, LensFocus } from "./eyeDynamics";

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

describe("targetPupil", () => {
  const quiet = { mic: 0, out: 0 };

  it("is narrow when off and wide open while listening", () => {
    expect(targetPupil("off", quiet, null, 0)).toBeLessThan(0.3);
    expect(targetPupil("listening", quiet, null, 0)).toBeGreaterThan(0.5);
  });

  it("contracts while thinking (concentration)", () => {
    for (const t of [0, 200, 400, 600]) {
      expect(targetPupil("thinking", quiet, null, t)).toBeLessThan(targetPupil("listening", quiet, null, t));
    }
  });

  it("dilates with the user's voice and with HAL's own voice", () => {
    expect(targetPupil("listening", { mic: 0.1, out: 0 }, null, 0)).toBeGreaterThan(targetPupil("listening", quiet, null, 0));
    expect(targetPupil("speaking", { mic: 0, out: 0.1 }, null, 0)).toBeGreaterThan(targetPupil("speaking", quiet, null, 0));
  });

  it("reacts to the user's expression", () => {
    const base = { present: true, seen: true, smiling: false, frowning: false, surprised: false, gesture: null, gaze: { x: 0.5, y: 0.5 } };
    const neutral = targetPupil("listening", quiet, base, 0);
    expect(targetPupil("listening", quiet, { ...base, surprised: true }, 0)).toBeGreaterThan(neutral);
    expect(targetPupil("listening", quiet, { ...base, frowning: true }, 0)).toBeLessThan(neutral);
  });

  it("stays within 0.1..1", () => {
    const wild = { present: true, seen: true, smiling: true, frowning: false, surprised: true, gesture: null, gaze: { x: 0.5, y: 0.5 } };
    expect(targetPupil("speaking", { mic: 9, out: 9 }, wild, 0)).toBeLessThanOrEqual(1);
    expect(targetPupil("off", quiet, { ...wild, surprised: false, frowning: true }, 0)).toBeGreaterThanOrEqual(0.1);
  });
});

describe("LensFocus", () => {
  it("starts in focus", () => {
    expect(new LensFocus().value).toBe(1);
  });

  it("blurs on refocus and becomes sharp again over time", () => {
    const f = new LensFocus();
    f.refocus(0.6);
    expect(f.value).toBeCloseTo(0.4);
    let previous = f.value;
    for (let i = 0; i < 10; i++) {
      f.step(50);
      expect(f.value).toBeGreaterThan(previous);
      previous = f.value;
    }
    f.step(1000);
    expect(f.value).toBeGreaterThan(0.98);
  });

  it("does not sharpen a lens that is already blurrier than requested", () => {
    const f = new LensFocus();
    f.refocus(0.8);
    f.refocus(0.2);
    expect(f.value).toBeCloseTo(0.2);
  });
});
