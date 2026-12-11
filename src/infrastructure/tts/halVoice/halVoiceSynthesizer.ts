import type { PreparedSpeech, SpeechSynthesizer } from "../../../application/ports";
import type { AudioEngine } from "../../audio/audioEngine";
import { WorkerRpc } from "../../workers/workerRpc";

/** Message to the HAL voice worker; an empty text only loads the voice. */
export interface HalVoiceRequest {
  text: string;
  /** Speech language (e.g. "de-DE"): the text is pronounced in it, with HAL's voice. */
  language: string;
}

/**
 * The fan-made HAL 9000 voice, running in the browser. Before the first
 * download the user must accept the private-use notice; otherwise the
 * fallback (browser voice) speaks instead.
 */
export class HalVoiceSynthesizer implements SpeechSynthesizer {
  private readonly rpc = new WorkerRpc<HalVoiceRequest, ArrayBuffer>(
    () => new Worker(new URL("./halVoiceWorker.ts", import.meta.url), { type: "module", name: "hal-voice" }),
  );
  private statusShown = false;

  constructor(
    private readonly audio: AudioEngine,
    /** Language of a sentence (HAL may switch language mid-conversation). */
    private readonly languageOf: (text: string) => string,
    private readonly fallback: SpeechSynthesizer,
    /** Resolves true once the user accepted the notice (asks on first use). */
    private readonly consent: () => Promise<boolean>,
    /** Shows download progress on first use; "" clears it. */
    private readonly onStatus: (text: string) => void = () => undefined,
  ) {}

  /** Starts downloading early (e.g. when HAL powers on), if the user already agreed. */
  preload(): void {
    this.rpc.call({ text: "", language: this.languageOf("") }, new AbortController().signal, this.status).then(this.clearStatus, this.clearStatus);
  }

  async prepare(text: string, signal: AbortSignal): Promise<PreparedSpeech> {
    const language = this.languageOf(text); // decided in sentence order, before any await
    if (!(await this.consent())) return this.fallback.prepare(text, signal);
    let wav: ArrayBuffer;
    try {
      wav = await this.rpc.call({ text, language }, signal, this.status);
    } finally {
      this.clearStatus();
    }
    const buffer = await this.audio.decode(wav);
    return {
      durationSeconds: buffer.duration / this.audio.playbackRate,
      play: (s) => this.audio.play(buffer, s),
    };
  }

  private readonly status = (text: string): void => {
    this.statusShown = true;
    this.onStatus(text);
  };

  private readonly clearStatus = (): void => {
    if (!this.statusShown) return;
    this.statusShown = false;
    this.onStatus("");
  };
}
