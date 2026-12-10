/**
 * Energy based voice activity detection as a pure state machine.
 * Feed it RMS levels with timestamps; it reports speech start/end.
 */
export interface VadOptions {
  /** Absolute minimum RMS that may count as speech. */
  minThreshold: number;
  /** Consecutive loud frames needed to start (debounces clicks). */
  startFrames: number;
  /** Silence after speech that ends an utterance. */
  silenceMs: number;
  /** Hard cap for one utterance. */
  maxUtteranceMs: number;
  /** Speech must be this many times louder than the noise floor. */
  noiseFactor?: number;
}

export type VadEvent = "speech-start" | "speech-end";

export class VoiceActivityDetector {
  private noiseFloor = 0;
  private loudFrames = 0;
  private speaking = false;
  private speechStart = 0;
  private lastVoice = 0;
  private utteranceMs = 0;

  constructor(private readonly opts: VadOptions) {}

  get isSpeaking(): boolean {
    return this.speaking;
  }

  get lastUtteranceMs(): number {
    return this.utteranceMs;
  }

  get threshold(): number {
    return Math.max(this.opts.minThreshold, this.noiseFloor * (this.opts.noiseFactor ?? 2.5));
  }

  /** Update the background noise estimate (call while nobody is talking). */
  observeNoise(rms: number): void {
    this.noiseFloor = this.noiseFloor === 0 ? rms : this.noiseFloor * 0.97 + rms * 0.03;
  }

  reset(): void {
    this.loudFrames = 0;
    this.speaking = false;
    this.utteranceMs = 0;
  }

  process(rms: number, now: number): VadEvent | null {
    const thr = this.threshold;
    if (!this.speaking) {
      if (rms > thr) {
        this.loudFrames++;
        if (this.loudFrames >= this.opts.startFrames) {
          this.speaking = true;
          this.speechStart = now;
          this.lastVoice = now;
          return "speech-start";
        }
      } else {
        this.loudFrames = 0;
        this.observeNoise(rms);
      }
      return null;
    }

    if (rms > thr * 0.6) this.lastVoice = now;
    const silentFor = now - this.lastVoice;
    const total = now - this.speechStart;
    if (silentFor >= this.opts.silenceMs || total >= this.opts.maxUtteranceMs) {
      this.speaking = false;
      this.loudFrames = 0;
      this.utteranceMs = this.lastVoice - this.speechStart + 20;
      if (total >= this.opts.maxUtteranceMs) this.utteranceMs = total;
      return "speech-end";
    }
    return null;
  }
}
