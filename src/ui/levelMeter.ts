/** Live microphone meter: a small waveform of bars that shows HAL is hearing you. */

const FLOOR = 0.08;

/**
 * Bar heights (0..1) for a mic RMS level. Speech at the detection threshold
 * fills about half the meter; bars are shaped tallest in the middle.
 */
export function meterBars(level: number, threshold: number, count: number): { heights: number[]; speaking: boolean } {
  const loudness = Math.min(1, Math.sqrt(Math.max(0, level) / (threshold * 4)));
  const mid = (count - 1) / 2;
  const heights = Array.from({ length: count }, (_, i) => {
    const shape = mid === 0 ? 1 : 1 - (Math.abs(i - mid) / mid) * 0.55;
    return Math.min(1, FLOOR + (1 - FLOOR) * loudness * shape);
  });
  return { heights, speaking: level >= threshold };
}

/** Renders `meterBars` into the `<span>` children of `root` on every animation frame. */
export class LevelMeter {
  private readonly bars: HTMLElement[];

  constructor(
    private readonly root: HTMLElement,
    private readonly source: () => { active: boolean; level: number; threshold: number },
  ) {
    this.bars = [...root.querySelectorAll<HTMLElement>("span")];
  }

  start(): void {
    const frame = () => {
      this.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  private render(): void {
    const { active, level, threshold } = this.source();
    this.root.hidden = !active;
    if (!active) return;
    const { heights, speaking } = meterBars(level, threshold, this.bars.length);
    this.bars.forEach((bar, i) => bar.style.setProperty("--h", (heights[i] ?? 0).toFixed(3)));
    this.root.dataset.speaking = String(speaking);
  }
}
