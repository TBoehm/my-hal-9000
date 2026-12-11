import type { HalState } from "../application/halController";
import type { UserCues } from "../domain/userCues";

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
  let x = (gaze.x - 0.5) * 2;
  let y = (gaze.y - 0.5) * 2;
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
    pupil += 0.08;
    if (cues.surprised) pupil += 0.15;
    if (cues.frowning) pupil -= 0.12;
  }
  return Math.min(1, Math.max(0.1, pupil));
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
