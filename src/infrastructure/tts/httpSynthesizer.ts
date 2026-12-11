import type { Settings } from "../../domain/settings";
import type { PreparedSpeech, SpeechSynthesizer } from "../../application/ports";
import type { AudioEngine } from "../audio/audioEngine";
import { safeText } from "../stt/transcriptionClient";
import type { HttpRequest } from "./speechRequests";

/** Generic "POST text → receive audio" synthesizer (OpenAI, ElevenLabs, OpenRouter). */
export class HttpSynthesizer implements SpeechSynthesizer {
  constructor(
    private readonly label: string,
    private readonly audio: AudioEngine,
    private readonly settings: () => Settings,
    private readonly buildRequest: (s: Settings, text: string) => HttpRequest | Promise<HttpRequest>,
  ) {}

  async prepare(text: string, signal: AbortSignal): Promise<PreparedSpeech> {
    const { url, init } = await this.buildRequest(this.settings(), text);
    const res = await fetch(url, { ...init, signal });
    if (!res.ok) throw new Error(`${this.label} speech synthesis failed (${res.status}): ${await safeText(res)}`);
    const buffer = await this.audio.decode(await res.arrayBuffer());
    return { play: (s) => this.audio.play(buffer, s) };
  }
}
