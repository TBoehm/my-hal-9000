import type { HalState } from "../application/halController";
import type { UserCues } from "../domain/userCues";
import {
  decayFlash,
  EYE_REACTION,
  gazeOffset,
  LensFocus,
  smoothGlow,
  Spring,
  targetExpression,
  targetGlow,
  targetPupil,
  type Levels,
} from "./eyeDynamics";

/** Drives the CSS custom properties that animate HAL's eye. */
export class EyeView {
  private glow = 0.05;
  private warm = 0;
  private flash = 0;
  private readonly gazeX = new Spring(0);
  private readonly gazeY = new Spring(0);
  private readonly pupil = new Spring(0.2);
  private readonly stretch = new Spring(0);
  private readonly focus = new LensFocus();
  private lastState: HalState = "off";
  private lastPresent = false;
  private lastTime = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly eye: HTMLElement,
    private readonly source: () => { state: HalState; levels: Levels; cues: UserCues | null },
  ) {}

  start(): void {
    const frame = (t: number) => {
      this.render(t);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /** Short bright pulse, e.g. when a gesture was recognised. */
  pulse(): void {
    this.flash = 1;
    this.focus.refocus(EYE_REACTION.flashRefocus);
    this.stretch.kick(EYE_REACTION.gestureKick);
  }

  boot(): void {
    document.body.classList.remove("booting");
    void document.body.offsetWidth; // restart the animation
    document.body.classList.add("booting");
    setTimeout(() => document.body.classList.remove("booting"), 1900);
  }

  private render(t: number): void {
    const { state, levels, cues } = this.source();
    const dt = this.lastTime ? Math.min(100, t - this.lastTime) : 16;
    this.lastTime = t;

    // The lens "hunts for focus" whenever something changes.
    const present = Boolean(cues?.present);
    if (state !== this.lastState) this.focus.refocus(state === "off" ? 0.2 : 0.5);
    if (present !== this.lastPresent) this.focus.refocus(0.6);
    this.lastState = state;
    this.lastPresent = present;
    this.focus.step(dt);

    const smileGlow = state === "off" ? 0 : this.warm * EYE_REACTION.smileGlow;
    this.glow = smoothGlow(this.glow, Math.min(1, targetGlow(state, levels, t) + smileGlow));
    this.pupil.step(targetPupil(state, levels, cues, t), dt);
    this.flash = decayFlash(this.flash, dt);
    const warmTarget = cues?.smiling ? 1 : 0;
    this.warm += (warmTarget - this.warm) * EYE_REACTION.warmFollow;

    const radius = this.eye.clientWidth * EYE_REACTION.gazeRange;
    const expression = targetExpression(state, cues);
    const target = cues?.present ? gazeOffset(cues.gaze, radius) : { x: 0, y: 0 };
    target.y += expression.lift * radius;
    if (Math.hypot(target.x - this.gazeX.value, target.y - this.gazeY.value) > radius * 0.6) this.focus.refocus(0.3);
    this.gazeX.step(target.x, dt);
    this.gazeY.step(target.y, dt);
    this.stretch.step(expression.stretch, dt);
    const stretch = Math.max(-0.4, Math.min(0.6, this.stretch.value));

    const s = this.root.style;
    s.setProperty("--glow", this.glow.toFixed(3));
    s.setProperty("--warm", this.warm.toFixed(3));
    s.setProperty("--flash", this.flash.toFixed(3));
    s.setProperty("--pupil", Math.max(0, this.pupil.value).toFixed(3));
    s.setProperty("--focus", this.focus.value.toFixed(3));
    s.setProperty("--gx", `${this.gazeX.value.toFixed(1)}px`);
    s.setProperty("--gy", `${this.gazeY.value.toFixed(1)}px`);
    // Squash & stretch keeps the volume: taller means narrower.
    s.setProperty("--sy", (1 + stretch).toFixed(3));
    s.setProperty("--sx", (1 / (1 + stretch)).toFixed(3));
  }
}
