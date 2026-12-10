import type { Settings } from "../../domain/settings";
import type { SpeechRecognizer } from "../../application/ports";

/** Picks the recognizer the user configured, at call time. */
export class RoutingRecognizer implements SpeechRecognizer {
  constructor(
    private readonly settings: () => Settings,
    private readonly byProvider: Record<Settings["sttProvider"], SpeechRecognizer>,
  ) {}

  listen(signal: AbortSignal, onInterim?: (text: string) => void): Promise<string | null> {
    return this.byProvider[this.settings().sttProvider].listen(signal, onInterim);
  }
}
