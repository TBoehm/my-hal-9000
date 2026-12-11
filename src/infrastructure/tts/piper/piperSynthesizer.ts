import { piperVoiceFor, type Settings } from "../../../domain/settings";
import type { PreparedSpeech, SpeechSynthesizer } from "../../../application/ports";
import type { AudioEngine } from "../../audio/audioEngine";
import { WorkerRpc } from "../../workers/workerRpc";

/** Message to the Piper worker; an empty text only loads the voice. */
export interface PiperRequest {
  voice: string;
  text: string;
}

/** Free, private speech output: Piper voices running in the browser. */
export class PiperSynthesizer implements SpeechSynthesizer {
  private readonly rpc = new WorkerRpc<PiperRequest, ArrayBuffer>(
    () => new Worker(new URL("./piperWorker.ts", import.meta.url), { type: "module", name: "piper" }),
  );
  private statusShown = false;

  constructor(
    private readonly audio: AudioEngine,
    private readonly settings: () => Settings,
    /** Shows download progress on first use; "" clears it. */
    private readonly onStatus: (text: string) => void = () => undefined,
  ) {}

  /** Starts downloading the voice early (e.g. when HAL powers on). */
  preload(): void {
    this.rpc
      .call({ voice: piperVoiceFor(this.settings()), text: "" }, new AbortController().signal, this.status)
      .then(this.clearStatus, this.clearStatus);
  }

  async prepare(text: string, signal: AbortSignal): Promise<PreparedSpeech> {
    let wav: ArrayBuffer;
    try {
      wav = await this.rpc.call({ voice: piperVoiceFor(this.settings()), text }, signal, this.status);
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
