import type { Settings } from "../../domain/settings";
import type { PreparedSpeech, SpeechSynthesizer } from "../../application/ports";
import type { AudioEngine } from "../audio/audioEngine";
import { safeText } from "../stt/transcriptionClient";
import type { HttpRequest } from "./speechRequests";

/** Generic "POST text → receive MP3" synthesizer (OpenAI, ElevenLabs). */
export class HttpSynthesizer implements SpeechSynthesizer {
  constructor(
    private readonly label: string,
    private readonly audio: AudioEngine,
    private readonly settings: () => Settings,
    private readonly buildRequest: (s: Settings, text: string) => HttpRequest,
  ) {}

  async prepare(text: string, signal: AbortSignal): Promise<PreparedSpeech> {
    const { url, init } = this.buildRequest(this.settings(), text);
    const res = await fetch(url, { ...init, signal });
    if (!res.ok) throw new Error(`${this.label}-Sprachausgabe fehlgeschlagen (${res.status}): ${await safeText(res)}`);
    const buffer = await this.audio.decode(await res.arrayBuffer());
    return { play: (s) => this.audio.play(buffer, s) };
  }
}
