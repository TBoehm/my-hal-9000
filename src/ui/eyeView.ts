import type { HalState } from "../application/halController";
import type { UserCues } from "../domain/userCues";
import { gazeOffset, smoothGlow, targetGlow, type Levels } from "./eyeDynamics";

/** Drives the CSS custom properties that animate HAL's eye. */
export class EyeView {
  private glow = 0.05;
  private warm = 0;
  private flash = 0;
  private gaze = { x: 0, y: 0 };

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
  }

  boot(): void {
    document.body.classList.remove("booting");
    void document.body.offsetWidth; // restart the animation
    document.body.classList.add("booting");
    setTimeout(() => document.body.classList.remove("booting"), 1900);
  }

  private render(t: number): void {
    const { state, levels, cues } = this.source();
    this.glow = smoothGlow(this.glow, targetGlow(state, levels, t));
    this.flash *= 0.9;
    const warmTarget = cues?.smiling ? 1 : 0;
    this.warm += (warmTarget - this.warm) * 0.05;

    const radius = this.eye.clientWidth * 0.06;
    const target = cues?.present ? gazeOffset(cues.gaze, radius) : { x: 0, y: 0 };
    this.gaze.x += (target.x - this.gaze.x) * 0.1;
    this.gaze.y += (target.y - this.gaze.y) * 0.1;

    const s = this.root.style;
    s.setProperty("--glow", this.glow.toFixed(3));
    s.setProperty("--warm", this.warm.toFixed(3));
    s.setProperty("--flash", this.flash.toFixed(3));
    s.setProperty("--gx", `${this.gaze.x.toFixed(1)}px`);
    s.setProperty("--gy", `${this.gaze.y.toFixed(1)}px`);
  }
}
