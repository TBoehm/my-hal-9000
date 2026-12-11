import type { HalState } from "../application/halController";
import type { UserCues } from "../domain/userCues";
import { gazeOffset, LensFocus, smoothGlow, targetGlow, targetPupil, type Levels } from "./eyeDynamics";

/** Drives the CSS custom properties that animate HAL's eye. */
export class EyeView {
  private glow = 0.05;
  private warm = 0;
  private flash = 0;
  private gaze = { x: 0, y: 0 };
  private pupil = 0.2;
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
    this.focus.refocus(0.35);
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

    this.glow = smoothGlow(this.glow, targetGlow(state, levels, t));
    this.pupil += (targetPupil(state, levels, cues, t) - this.pupil) * 0.12;
    this.flash *= 0.9;
    const warmTarget = cues?.smiling ? 1 : 0;
    this.warm += (warmTarget - this.warm) * 0.05;

    const radius = this.eye.clientWidth * 0.06;
    const target = cues?.present ? gazeOffset(cues.gaze, radius) : { x: 0, y: 0 };
    if (Math.hypot(target.x - this.gaze.x, target.y - this.gaze.y) > radius * 0.6) this.focus.refocus(0.3);
    this.gaze.x += (target.x - this.gaze.x) * 0.1;
    this.gaze.y += (target.y - this.gaze.y) * 0.1;

    const s = this.root.style;
    s.setProperty("--glow", this.glow.toFixed(3));
    s.setProperty("--warm", this.warm.toFixed(3));
    s.setProperty("--flash", this.flash.toFixed(3));
    s.setProperty("--pupil", this.pupil.toFixed(3));
    s.setProperty("--focus", this.focus.value.toFixed(3));
    s.setProperty("--gx", `${this.gaze.x.toFixed(1)}px`);
    s.setProperty("--gy", `${this.gaze.y.toFixed(1)}px`);
  }
}
