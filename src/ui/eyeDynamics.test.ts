import {
  targetGlow,
  smoothGlow,
  gazeOffset,
  targetPupil,
  LensFocus,
  EYE_REACTION,
  decayFlash,
  Spring,
  targetExpression,
  blinkCurve,
} from "./eyeDynamics";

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

  it("amplifies small head movements so the lens visibly follows the user", () => {
    // A face only a quarter of the frame off-centre already turns the lens almost fully.
    expect(gazeOffset({ x: 0.75, y: 0.5 }, 10).x).toBeGreaterThanOrEqual(8);
    expect(gazeOffset({ x: 0.5, y: 0.3 }, 10).y).toBeLessThanOrEqual(-6);
  });
});

describe("EYE_REACTION", () => {
  it("lets the lens travel a clearly visible distance", () => {
    expect(EYE_REACTION.gazeRange).toBeGreaterThanOrEqual(0.12);
  });
});

describe("decayFlash", () => {
  it("fades a gesture flash out over roughly half a second", () => {
    let flash = 1;
    for (let i = 0; i < 10; i++) flash = decayFlash(flash, 16);
    expect(flash).toBeGreaterThan(0.5); // still bright after ~160 ms
    for (let i = 0; i < 40; i++) flash = decayFlash(flash, 16);
    expect(flash).toBeLessThan(0.1); // gone after ~800 ms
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

  it("reacts strongly: surprise opens the pupil wide, a frown narrows it sharply", () => {
    const base = { present: true, seen: true, smiling: false, frowning: false, surprised: false, gesture: null, gaze: { x: 0.5, y: 0.5 } };
    const neutral = targetPupil("thinking", quiet, base, 0);
    expect(targetPupil("thinking", quiet, { ...base, surprised: true }, 0) - neutral).toBeGreaterThanOrEqual(0.3);
    expect(neutral - targetPupil("thinking", quiet, { ...base, frowning: true }, 0)).toBeGreaterThanOrEqual(0.2);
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

describe("Spring", () => {
  it("overshoots its target like a cartoon and then settles", () => {
    const s = new Spring(0);
    let max = 0;
    for (let i = 0; i < 120; i++) {
      s.step(1, 16);
      max = Math.max(max, s.value);
    }
    expect(max).toBeGreaterThan(1.05);
    expect(s.value).toBeCloseTo(1, 2);
  });

  it("wobbles after a kick and comes back to rest", () => {
    const s = new Spring(0);
    s.kick(5);
    s.step(0, 16);
    expect(s.value).not.toBe(0);
    for (let i = 0; i < 200; i++) s.step(0, 16);
    expect(s.value).toBeCloseTo(0, 2);
  });

  it("stays stable with long frames", () => {
    const s = new Spring(0);
    for (let i = 0; i < 20; i++) s.step(1, 100);
    expect(s.value).toBeCloseTo(1, 1);
  });
});

describe("targetExpression", () => {
  const base = { present: true, seen: true, smiling: false, frowning: false, surprised: false, gesture: null, gaze: { x: 0.5, y: 0.5 } };

  it("keeps the shutters open for a neutral face", () => {
    const e = targetExpression("listening", base);
    expect(e.lidTop).toBeLessThan(0.1);
    expect(e.lidBottom).toBeLessThan(0.1);
    expect(e.stretch).toBe(0);
  });

  it("smiles back with a raised lower shutter (happy robot eye)", () => {
    const e = targetExpression("listening", { ...base, smiling: true });
    expect(e.lidBottom).toBeGreaterThanOrEqual(0.25);
    expect(e.lidTop).toBeLessThan(0.1);
  });

  it("looks sceptical at a frown with a lowered, slanted upper shutter", () => {
    const e = targetExpression("listening", { ...base, frowning: true });
    expect(e.lidTop).toBeGreaterThanOrEqual(0.25);
    expect(Math.abs(e.tilt)).toBeGreaterThan(5);
  });

  it("stretches wide open when the user is surprised", () => {
    const e = targetExpression("listening", { ...base, surprised: true });
    expect(e.stretch).toBeGreaterThan(0.1);
    expect(e.lidTop).toBe(0);
    expect(e.lidBottom).toBe(0);
  });

  it("looks sleepy when switched off", () => {
    expect(targetExpression("off", null).lidTop).toBeGreaterThanOrEqual(0.3);
  });
});

describe("blinkCurve", () => {
  it("closes quickly and reopens", () => {
    expect(blinkCurve(0)).toBe(0);
    expect(blinkCurve(EYE_REACTION.blinkMs / 2)).toBeGreaterThan(0.9);
    expect(blinkCurve(EYE_REACTION.blinkMs)).toBe(0);
    expect(blinkCurve(-10)).toBe(0);
  });
});
