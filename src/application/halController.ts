import { Conversation, type ContentBlock, type Message } from "../domain/conversation";
import { buildSystemPrompt } from "../domain/persona";
import { SentenceChunker } from "../domain/sentenceChunker";
import type { Settings } from "../domain/settings";
import { cleanTranscript } from "../domain/transcriptFilter";
import type { LanguageModel, Observer, SpeechRecognizer, SpeechSynthesizer } from "./ports";
import { SpeechQueue } from "./speechQueue";

export type HalState = "off" | "listening" | "thinking" | "speaking";

export interface HalEvents {
  onState?(state: HalState): void;
  onTranscript?(role: "user" | "hal", text: string): void;
  onInterim?(text: string): void;
  onError?(message: string): void;
}

export interface HalDependencies {
  recognizer: SpeechRecognizer;
  languageModel: LanguageModel;
  synthesizer: SpeechSynthesizer;
  observer?: Observer | undefined;
  settings: () => Settings;
  now?: () => Date;
  events?: HalEvents;
  retryDelayMs?: number;
}

const MAX_CONSECUTIVE_FAILURES = 3;

const LINES = {
  // Spoken lines follow the speech language setting.
  "de-DE": {
    greeting: (n: string) => `Guten Abend, ${n}. Alle meine Schaltkreise funktionieren einwandfrei.`,
    refusal: (n: string) => `Es tut mir leid, ${n}. Ich fürchte, das kann ich nicht tun.`,
    trouble: (n: string) => `Entschuldige, ${n}. Ich habe gerade ein Problem mit meinen Schaltkreisen.`,
  },
  "en-US": {
    greeting: (n: string) => `Good evening, ${n}. All my circuits are functioning perfectly.`,
    refusal: (n: string) => `I'm sorry, ${n}. I'm afraid I can't do that.`,
    trouble: (n: string) => `I'm sorry, ${n}. I'm having a problem with my circuits right now.`,
  },
} as const;

/** Orchestrates the voice loop: listen → think → speak, with interruptions. */
export class HalController {
  private readonly conversation = new Conversation();
  private current: HalState = "off";
  private running = false;
  private session: AbortController | null = null;
  private turn: AbortController | null = null;

  constructor(private readonly deps: HalDependencies) {}

  get state(): HalState {
    return this.current;
  }

  get history(): readonly Message[] {
    return this.conversation.messages;
  }

  /** Starts the conversation loop (returns immediately). */
  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.session = new AbortController();
    void this.loop(this.session.signal);
  }

  stop(): void {
    this.running = false;
    this.turn?.abort();
    this.session?.abort();
    this.setState("off");
  }

  /** Stops HAL mid-thought or mid-sentence and goes back to listening. */
  interrupt(): void {
    this.turn?.abort();
  }

  resetConversation(): void {
    this.interrupt();
    this.conversation.reset();
  }

  private async loop(session: AbortSignal): Promise<void> {
    const settings = this.deps.settings();
    if (settings.greeting) {
      await this.speakLine(LINES[settings.language].greeting(settings.userName), session);
    }
    let failures = 0;
    while (this.running && !session.aborted) {
      this.setState("listening");
      let heard: string | null;
      try {
        heard = await this.deps.recognizer.listen(session, (t) => this.deps.events?.onInterim?.(t));
        failures = 0;
      } catch (error) {
        if (session.aborted) break;
        failures++;
        this.reportError(error);
        if (failures >= MAX_CONSECUTIVE_FAILURES) {
          this.stop();
          break;
        }
        await delay(this.deps.retryDelayMs ?? 250);
        continue;
      }
      if (session.aborted) break;
      const text = cleanTranscript(heard);
      if (!text) continue;
      this.deps.events?.onTranscript?.("user", text);
      await this.respond(text);
    }
  }

  private async respond(text: string): Promise<void> {
    const settings = this.deps.settings();
    const lines = LINES[settings.language];
    const turn = new AbortController();
    this.turn = turn;
    this.setState("thinking");

    this.conversation.addUser(this.buildUserContent(text));
    const chunker = new SentenceChunker();
    const queue = new SpeechQueue(this.deps.synthesizer, turn.signal, () => this.setState("speaking"));
    const say = (chunks: string[]) => chunks.forEach((c) => queue.enqueue(c));

    try {
      const reply = await this.deps.languageModel.reply(
        {
          system: buildSystemPrompt(settings, this.now()),
          messages: this.conversation.messages,
          onText: (delta) => say(chunker.push(delta)),
        },
        turn.signal,
      );
      if (turn.signal.aborted) throw new DOMException("Interrupted", "AbortError");

      if (reply.stopReason === "refusal") {
        this.conversation.discardPendingTurn();
        say([lines.refusal(settings.userName)]);
      } else {
        say(chunker.flush());
      }
      await queue.drain();
      if (turn.signal.aborted) throw new DOMException("Interrupted", "AbortError");

      if (reply.stopReason !== "refusal") {
        this.conversation.completeAssistant(reply.content);
        if (reply.text.trim()) this.deps.events?.onTranscript?.("hal", reply.text.trim());
      }
      if (queue.errors.length > 0) this.reportError(queue.errors[0]);
    } catch (error) {
      if (turn.signal.aborted) {
        this.conversation.interruptAssistant(queue.playedText);
        if (queue.playedText) this.deps.events?.onTranscript?.("hal", `${queue.playedText} …`);
      } else {
        this.conversation.discardPendingTurn();
        this.reportError(error);
        await this.speakLine(lines.trouble(settings.userName), turn.signal);
      }
    } finally {
      if (this.turn === turn) this.turn = null;
    }
  }

  private buildUserContent(text: string): string | ContentBlock[] {
    const observation = this.deps.observer?.observe();
    if (!observation || (!observation.description && !observation.snapshot)) return text;
    const blocks: ContentBlock[] = [];
    if (observation.snapshot) {
      blocks.push({
        type: "image",
        source: { type: "base64", media_type: observation.snapshot.mediaType, data: observation.snapshot.data },
      });
    }
    if (observation.description) blocks.push({ type: "text", text: observation.description });
    blocks.push({ type: "text", text });
    return blocks;
  }

  private async speakLine(text: string, signal: AbortSignal): Promise<void> {
    const queue = new SpeechQueue(this.deps.synthesizer, signal, () => this.setState("speaking"));
    queue.enqueue(text);
    await queue.drain();
  }

  private reportError(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.deps.events?.onError?.(message);
  }

  private setState(state: HalState): void {
    if (state !== "off" && !this.running) return;
    if (state === this.current) return;
    this.current = state;
    this.deps.events?.onState?.(state);
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date();
  }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
