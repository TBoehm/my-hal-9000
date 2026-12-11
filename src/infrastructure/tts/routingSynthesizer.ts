import { effectiveTtsProvider, type Settings } from "../../domain/settings";
import type { PreparedSpeech, SpeechSynthesizer } from "../../application/ports";

export class RoutingSynthesizer implements SpeechSynthesizer {
  constructor(
    private readonly settings: () => Settings,
    private readonly byProvider: Record<Settings["ttsProvider"], SpeechSynthesizer>,
  ) {}

  prepare(text: string, signal: AbortSignal): Promise<PreparedSpeech> {
    return this.byProvider[effectiveTtsProvider(this.settings())].prepare(text, signal);
  }
}
