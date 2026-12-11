import type { SpeechSynthesizer } from "./ports";

export type PreviewStatus =
  | { phase: "idle" }
  | { phase: "preparing" }
  /** total/remaining are in seconds, or null when the voice reports no length. */
  | { phase: "playing"; total: number | null; remaining: number | null; estimated: boolean };

export type PreviewOutcome = "finished" | "stopped" | "superseded";

export interface Clock {
  /** Milliseconds. */
  now(): number;
  /** Calls cb every `ms` milliseconds until the returned function is called. */
  every(ms: number, cb: () => void): () => void;
}

interface Run {
  controller: AbortController;
  endedBy: PreviewOutcome | null;
}

/**
 * Plays one voice sample at a time (the "Test voice" button): starting a new
 * sample cuts off the previous one, and a countdown is reported while it plays.
 */
export class VoicePreview {
  private current: Run | null = null;

  constructor(
    private readonly synthesizer: SpeechSynthesizer,
    private readonly clock: Clock,
    private readonly onStatus: (status: PreviewStatus) => void,
    private readonly tickMs = 100,
  ) {}

  get active(): boolean {
    return this.current !== null;
  }

  async play(text: string): Promise<PreviewOutcome> {
    this.end("superseded");
    const run: Run = { controller: new AbortController(), endedBy: null };
    this.current = run;
    this.onStatus({ phase: "preparing" });

    let stopTicking = () => {};
    try {
      const speech = await this.synthesizer.prepare(text, run.controller.signal);
      if (run.endedBy) return run.endedBy;

      const total = speech.durationSeconds ?? null;
      const estimated = total !== null && speech.durationIsEstimate === true;
      const started = this.clock.now();
      const report = () => {
        const remaining = total === null ? null : Math.max(0, total - (this.clock.now() - started) / 1000);
        this.onStatus({ phase: "playing", total, remaining, estimated });
      };
      report();
      if (total !== null) stopTicking = this.clock.every(this.tickMs, report);

      await speech.play(run.controller.signal);
      return run.endedBy ?? "finished";
    } catch (e) {
      if (run.endedBy) return run.endedBy;
      throw e;
    } finally {
      stopTicking();
      if (this.current === run) {
        this.current = null;
        this.onStatus({ phase: "idle" });
      }
    }
  }

  /** Stops the sample that is playing, if any. */
  stop(): void {
    if (!this.current) return;
    this.end("stopped");
    this.onStatus({ phase: "idle" });
  }

  private end(outcome: PreviewOutcome): void {
    const run = this.current;
    if (!run) return;
    this.current = null;
    run.endedBy = outcome;
    run.controller.abort();
  }
}
