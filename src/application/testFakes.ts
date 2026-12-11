/* Test doubles for the application ports. */
import type {
  CameraObservation,
  LanguageModel,
  ModelReply,
  ModelRequest,
  Observer,
  PreparedSpeech,
  SpeechRecognizer,
  SpeechSynthesizer,
} from "./ports";

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    });
  });

export class FakeSynthesizer implements SpeechSynthesizer {
  prepared: string[] = [];
  played: string[] = [];
  aborted: string[] = [];
  playMs: number;
  onPlay?: (text: string) => void;
  constructor(
    private readonly opts: {
      prepareDelays?: Record<string, number>;
      playMs?: number;
      failOn?: string[];
      durationSeconds?: number;
    } = {},
  ) {
    this.playMs = opts.playMs ?? 0;
  }
  async prepare(text: string): Promise<PreparedSpeech> {
    this.prepared.push(text);
    await sleep(this.opts.prepareDelays?.[text] ?? 0);
    if (this.opts.failOn?.includes(text)) throw new Error(`cannot synthesize ${text}`);
    return {
      durationSeconds: this.opts.durationSeconds,
      play: async (signal: AbortSignal) => {
        this.played.push(text);
        this.onPlay?.(text);
        await sleep(this.playMs, signal);
        if (signal.aborted) this.aborted.push(text);
      },
    };
  }
}

export class FakeRecognizer implements SpeechRecognizer {
  alwaysFail: Error | null = null;
  private resolveExhausted!: () => void;
  readonly exhausted = new Promise<void>((r) => (this.resolveExhausted = r));
  constructor(private readonly queue: (string | null)[]) {}
  async listen(signal: AbortSignal): Promise<string | null> {
    if (this.alwaysFail) {
      this.resolveExhausted();
      throw this.alwaysFail;
    }
    const next = this.queue.shift();
    if (next === undefined) {
      this.resolveExhausted();
      await new Promise<void>((r) => signal.addEventListener("abort", () => r()));
      return null;
    }
    return next;
  }
}

export class FakeLanguageModel implements LanguageModel {
  requests: ModelRequest[] = [];
  stopReason: string | null = "end_turn";
  failNext: Error | null = null;
  constructor(private readonly replies: string[][]) {}
  async reply(req: ModelRequest, signal: AbortSignal): Promise<ModelReply> {
    this.requests.push({ ...req, messages: structuredClone([...req.messages]) });
    if (this.failNext) {
      const e = this.failNext;
      this.failNext = null;
      throw e;
    }
    const deltas = this.replies.shift() ?? ["..."];
    if (this.stopReason === "refusal") return { content: [], text: "", stopReason: "refusal" };
    let text = "";
    for (const d of deltas) {
      if (signal.aborted) break;
      text += d;
      req.onText(d);
      await sleep(0);
    }
    return { content: [{ type: "text", text }], text, stopReason: this.stopReason };
  }
}

export class FakeObserver implements Observer {
  constructor(
    private readonly description: string | null,
    private readonly snapshot: CameraObservation["snapshot"] = null,
  ) {}
  observe(): CameraObservation {
    return { description: this.description, snapshot: this.snapshot };
  }
}
