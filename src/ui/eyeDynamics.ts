import type { HalState } from "../application/halController";
import type { UserCues } from "../domain/userCues";

/**
 * Tuning knobs for how strongly HAL's eye reacts to the user in front of the
 * camera. Raise or lower these to make the eye livelier or calmer.
 */
export const EYE_REACTION = {
  /** How far the lens can travel, as a fraction of the eye's width. */
  gazeRange: 0.13,
  /** Amplifies head movement: a face this far off-centre already reaches the edge (1 / gain). */
  gazeGain: 1.8,
  /** Pupil changes when someone is present, surprised or frowning. */
  pupilPresent: 0.1,
  pupilSurprise: 0.35,
  pupilFrown: -0.28,
  /** How quickly the warm "smile" colour fades in and out (0..1 per frame). */
  warmFollow: 0.08,
  /** Extra glow while the user smiles. */
  smileGlow: 0.2,
  /** Gesture flash fade-out time constant in milliseconds. */
  flashDecayMs: 280,
  /** How much a gesture flash blurs the lens before it refocuses (0..1). */
  flashRefocus: 0.6,
  /** Squash & stretch kick a gesture gives the eye (spring velocity). */
  gestureKick: 9,
  /** Robot shutter expressions: how far each lid closes (0..1 of the glass) and the slant in degrees. */
  smileLidBottom: 0.4,
  frownLidTop: 0.34,
  frownTilt: -14,
  sleepyLidTop: 0.38,
  sleepyLidBottom: 0.12,
  /** Vertical stretch when surprised, squash when smiling (fraction of size). */
  surpriseStretch: 0.2,
  smileSquash: -0.08,
  /** Blink duration and pause range in milliseconds. */
  blinkMs: 170,
  blinkEveryMs: [2800, 6500] as const,
  /** Spring feel: higher stiffness = snappier, lower damping = bouncier. */
  springStiffness: 170,
  springDamping: 13,
} as const;

export interface Levels {
  mic: number;
  out: number;
}

/** How brightly HAL's eye should glow right now (0..1). */
export function targetGlow(state: HalState, levels: Levels, timeMs: number): number {
  switch (state) {
    case "off":
      return 0.05;
    case "listening":
      return Math.min(1, 0.4 + Math.min(0.5, levels.mic * 7));
    case "thinking":
      return 0.48 + 0.2 * Math.sin((timeMs / 1000) * Math.PI * 2 * 0.75);
    case "speaking":
      return Math.min(1, 0.5 + Math.min(0.5, levels.out * 6));
  }
}

/** Exponential smoothing with quick attack and slower release. */
export function smoothGlow(current: number, target: number): number {
  const k = target > current ? 0.45 : 0.12;
  return current + (target - current) * k;
}

/** Converts a normalised gaze target into a pixel offset inside a circle. */
export function gazeOffset(gaze: { x: number; y: number }, radius: number): { x: number; y: number } {
  const gain = EYE_REACTION.gazeGain;
  let x = (gaze.x - 0.5) * 2 * gain;
  let y = (gaze.y - 0.5) * 2 * gain;
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  return { x: x * radius, y: y * radius };
}

/**
 * How wide HAL's pupil (the bright core of the lens) should be, 0..1.
 * Open and attentive while listening, contracted while concentrating,
 * pulsing with speech, and reacting to the user's expression.
 */
export function targetPupil(state: HalState, levels: Levels, cues: UserCues | null, timeMs: number): number {
  let pupil: number;
  switch (state) {
    case "off":
      pupil = 0.2;
      break;
    case "listening":
      pupil = 0.6 + Math.min(0.25, levels.mic * 4);
      break;
    case "thinking":
      pupil = 0.32 + 0.06 * Math.sin((timeMs / 1000) * Math.PI * 2 * 1.2);
      break;
    case "speaking":
      pupil = 0.45 + Math.min(0.35, levels.out * 5);
      break;
  }
  if (cues?.present) {
    pupil += EYE_REACTION.pupilPresent;
    if (cues.surprised) pupil += EYE_REACTION.pupilSurprise;
    if (cues.frowning) pupil += EYE_REACTION.pupilFrown;
  }
  return Math.min(1, Math.max(0.1, pupil));
}

/** Frame-rate independent fade-out of a gesture flash. */
export function decayFlash(flash: number, dtMs: number): number {
  return flash * Math.exp(-dtMs / EYE_REACTION.flashDecayMs);
}

/**
 * Optical "refocus" of the lens: drops to a blurred value and eases back to
 * sharp (1) – like a camera lens hunting for focus.
 */
export class LensFocus {
  private current = 1;

  get value(): number {
    return this.current;
  }

  /** Blur by `amount` (0..1); never makes an already blurrier lens sharper. */
  refocus(amount: number): void {
    this.current = Math.min(this.current, 1 - Math.min(1, Math.max(0, amount)));
  }

  step(dtMs: number): void {
    this.current += (1 - this.current) * (1 - Math.exp(-dtMs / 160));
  }
}

/**
 * Damped spring for cartoon-like motion: it overshoots its target a little
 * and settles, which gives the eye its squash, stretch and bounce.
 */
export class Spring {
  private velocity = 0;

  constructor(
    private current: number,
    private readonly stiffness: number = EYE_REACTION.springStiffness,
    private readonly damping: number = EYE_REACTION.springDamping,
  ) {}

  get value(): number {
    return this.current;
  }

  /** Adds velocity, e.g. to make the eye wobble after a gesture. */
  kick(velocity: number): void {
    this.velocity += velocity;
  }

  step(target: number, dtMs: number): number {
    // Fixed small sub-steps keep the spring stable even with long frames.
    let remaining = Math.min(dtMs, 250) / 1000;
    while (remaining > 0) {
      const h = Math.min(remaining, 1 / 120);
      const accel = this.stiffness * (target - this.current) - this.damping * this.velocity;
      this.velocity += accel * h;
      this.current += this.velocity * h;
      remaining -= h;
    }
    return this.current;
  }
}

export interface Expression {
  /** How far the upper shutter closes (0..1 of the glass height). */
  lidTop: number;
  /** How far the lower shutter rises (0..1 of the glass height). */
  lidBottom: number;
  /** Slant of the upper shutter in degrees. */
  tilt: number;
  /** Vertical stretch (> 0) or squash (< 0) of the lens core. */
  stretch: number;
}

/** The robot "face" HAL pulls in reaction to the user's expression. */
export function targetExpression(state: HalState, cues: UserCues | null): Expression {
  const r = EYE_REACTION;
  if (state === "off") return { lidTop: r.sleepyLidTop, lidBottom: r.sleepyLidBottom, tilt: 0, stretch: 0 };
  const e: Expression = { lidTop: 0, lidBottom: 0, tilt: 0, stretch: 0 };
  if (!cues?.present) return e;
  if (cues.surprised) return { ...e, stretch: r.surpriseStretch };
  if (cues.smiling) {
    e.lidBottom = r.smileLidBottom;
    e.stretch = r.smileSquash;
  }
  if (cues.frowning) {
    e.lidTop = r.frownLidTop;
    e.tilt = r.frownTilt;
  }
  return e;
}

/** Lid closure (0..1) during a blink, `sinceMs` after it started. */
export function blinkCurve(sinceMs: number): number {
  const d = EYE_REACTION.blinkMs;
  if (sinceMs <= 0 || sinceMs >= d) return 0;
  return Math.sin((sinceMs / d) * Math.PI);
}
