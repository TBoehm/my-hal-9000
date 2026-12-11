import type { Settings } from "../../domain/settings";
import type { PreparedSpeech, SpeechSynthesizer } from "../../application/ports";
import { estimateSpeechSeconds } from "../../domain/speechDuration";

const RATE = 0.88;

/** Offline fallback using the operating system's voices (no key needed). */
export class BrowserSynthesizer implements SpeechSynthesizer {
  constructor(private readonly settings: () => Settings) {}

  async prepare(text: string): Promise<PreparedSpeech> {
    if (!("speechSynthesis" in window)) throw new Error("This browser has no built-in speech synthesis.");
    const s = this.settings();
    return {
      durationSeconds: estimateSpeechSeconds(text, RATE),
      durationIsEstimate: true,
      play: (signal) =>
        new Promise<void>((resolve) => {
          if (signal.aborted) return resolve();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = s.language;
          u.voice = pickVoice(s) ?? null;
          u.rate = RATE;
          u.pitch = s.halFilter ? 0.75 : 1;
          const finish = () => {
            signal.removeEventListener("abort", onAbort);
            resolve();
          };
          const onAbort = () => {
            speechSynthesis.cancel();
            finish();
          };
          u.onend = finish;
          u.onerror = finish;
          signal.addEventListener("abort", onAbort, { once: true });
          speechSynthesis.speak(u);
        }),
    };
  }
}

export function availableBrowserVoices(language: string): SpeechSynthesisVoice[] {
  if (!("speechSynthesis" in window)) return [];
  const prefix = language.slice(0, 2);
  return speechSynthesis.getVoices().filter((v) => v.lang.startsWith(prefix));
}

function pickVoice(s: Settings): SpeechSynthesisVoice | undefined {
  const voices = availableBrowserVoices(s.language);
  return (
    voices.find((v) => v.name === s.browserVoice) ??
    voices.find((v) => /male|männlich|daniel|markus|yannick|thomas|alex/i.test(v.name)) ??
    voices[0]
  );
}
