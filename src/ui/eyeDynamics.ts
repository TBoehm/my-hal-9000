import type { HalState } from "../application/halController";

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
