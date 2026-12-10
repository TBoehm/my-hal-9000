import type { PreparedSpeech, SpeechSynthesizer } from "./ports";

/**
 * Synthesizes chunks in parallel (as soon as they arrive) but plays them
 * strictly in order – the key to low perceived latency.
 */
export class SpeechQueue {
  private chain: Promise<void> = Promise.resolve();
  private readonly started: string[] = [];
  readonly errors: unknown[] = [];

  constructor(
    private readonly synthesizer: SpeechSynthesizer,
    private readonly signal: AbortSignal,
    private readonly onChunkStart?: (text: string) => void,
  ) {}

  /** Text of all chunks that started playing (what the user heard). */
  get playedText(): string {
    return this.started.join(" ");
  }

  enqueue(text: string): void {
    const prepared: Promise<PreparedSpeech | null> = this.synthesizer
      .prepare(text, this.signal)
      .catch((error: unknown) => {
        if (!this.signal.aborted) this.errors.push(error);
        return null;
      });
    this.chain = this.chain.then(async () => {
      const speech = await prepared;
      if (!speech || this.signal.aborted) return;
      this.started.push(text);
      this.onChunkStart?.(text);
      try {
        await speech.play(this.signal);
      } catch (error) {
        if (!this.signal.aborted) this.errors.push(error);
      }
    });
  }

  drain(): Promise<void> {
    return this.chain;
  }
}
