import { buildLensMap } from "./lensMapping";

const SIZE = 180; // px – reflections are soft, low resolution is fine (and cheap)
const FPS = 20;

/**
 * Renders a faint, curved reflection of the camera image onto HAL's lens.
 * Purely cosmetic and fully local.
 */
export class LensReflection {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly scratch = document.createElement("canvas");
  private readonly scratchCtx: CanvasRenderingContext2D | null;
  private readonly map = buildLensMap(SIZE, 0.9);
  private readonly output: ImageData | null;
  private last = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly source: () => HTMLVideoElement | null,
    private readonly intensity: () => number,
  ) {
    canvas.width = canvas.height = SIZE;
    this.scratch.width = this.scratch.height = SIZE;
    this.ctx = canvas.getContext("2d");
    this.scratchCtx = this.scratch.getContext("2d", { willReadFrequently: true });
    this.output = this.ctx?.createImageData(SIZE, SIZE) ?? null;
  }

  start(): void {
    const frame = (t: number) => {
      if (t - this.last >= 1000 / FPS) {
        this.last = t;
        this.render();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  private render(): void {
    const video = this.source();
    const intensity = this.intensity();
    const active = Boolean(video && video.readyState >= 2 && video.videoWidth > 0 && intensity > 0);
    this.canvas.style.opacity = active ? String(intensity) : "0";
    if (!active || !video || !this.ctx || !this.scratchCtx || !this.output) return;

    // Centre square crop, mirrored (a reflection is a mirror image).
    const side = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - side) / 2;
    const sy = (video.videoHeight - side) / 2;
    const s = this.scratchCtx;
    s.save();
    s.translate(SIZE, 0);
    s.scale(-1, 1);
    s.drawImage(video, sx, sy, side, side, 0, 0, SIZE, SIZE);
    s.restore();

    const src = s.getImageData(0, 0, SIZE, SIZE).data;
    const out = this.output.data;
    for (let i = 0; i < this.map.length; i++) {
      const from = this.map[i] ?? -1;
      const o = i * 4;
      if (from < 0) {
        out[o + 3] = 0;
        continue;
      }
      const f = from * 4;
      out[o] = src[f] ?? 0;
      out[o + 1] = src[f + 1] ?? 0;
      out[o + 2] = src[f + 2] ?? 0;
      out[o + 3] = 255;
    }
    this.ctx.putImageData(this.output, 0, 0);
  }
}
