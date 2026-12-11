import type { Settings } from "../../domain/settings";
import type { SpeechRecognizer } from "../../application/ports";

/* Minimal typings – the Web Speech API is not in lib.dom for all targets. */
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function webSpeechAvailable(): boolean {
  return getCtor() !== null;
}

function getCtor(): SpeechRecognitionCtor | null {
  const w = window as unknown as Record<string, SpeechRecognitionCtor | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Free, streaming recognizer built into Chrome, Edge and Safari. */
export class WebSpeechRecognizer implements SpeechRecognizer {
  constructor(private readonly settings: () => Settings) {}

  listen(signal: AbortSignal, onInterim?: (text: string) => void): Promise<string | null> {
    const Ctor = getCtor();
    if (!Ctor) {
      return Promise.reject(
        new Error("This browser has no built-in speech recognition. Please choose Whisper (OpenAI/Groq)."),
      );
    }
    return new Promise((resolve, reject) => {
      const rec = new Ctor();
      rec.lang = this.settings().language;
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let finalText = "";
      let interim = "";
      let settled = false;
      const done = (value: string | null, error?: Error) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener("abort", onAbort);
        if (error) reject(error);
        else resolve(value);
      };
      const onAbort = () => {
        rec.abort();
        done(null);
      };
      signal.addEventListener("abort", onAbort, { once: true });

      rec.onresult = (e) => {
        interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (!r) continue;
          if (r.isFinal) finalText += r[0].transcript;
          else interim += r[0].transcript;
        }
        onInterim?.((finalText + interim).trim());
      };
      rec.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") return done(null);
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          return done(null, new Error("Microphone access denied."));
        }
        if (e.error === "network") {
          return done(
            null,
            new Error(
              "The browser's speech recognition service is unreachable (some browsers such as Brave block it). Use Chrome or Edge, or switch Ears to Whisper.",
            ),
          );
        }
        done(null, new Error(`Speech recognition: ${e.error}`));
      };
      rec.onend = () => done((finalText || interim).trim() || null);
      rec.start();
    });
  }
}
