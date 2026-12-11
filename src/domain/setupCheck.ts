/** First-run system check: what HAL still needs before brain, ears and voice work. */
import { missingRequirements, type Settings } from "./settings";

/** What the current browser can do (detected by infrastructure). */
export interface Capabilities {
  speechRecognition: boolean;
  speechSynthesis: boolean;
  microphone: boolean;
}

export type SetupItemId = "brain" | "ears" | "voice";
export type SetupStatus = "ready" | "missing" | "unsupported";

export interface SetupItem {
  id: SetupItemId;
  status: SetupStatus;
  detail: string;
  /** Show the hint that an OpenRouter account is a quick way to get a key. */
  suggestOpenRouter: boolean;
}

const CHROME_OR_EDGE = "Google Chrome or Microsoft Edge";

/** Model, phonemizer and speech runtime of the HAL voice together. */
export const HAL_VOICE_DOWNLOAD_MB = 95;

function brain(s: Settings): SetupItem {
  if (s.llmProvider === "openrouter") {
    return s.openrouterKey
      ? { id: "brain", status: "ready", detail: `OpenRouter · ${s.openrouterModel}`, suggestOpenRouter: false }
      : { id: "brain", status: "missing", detail: "No OpenRouter API key yet.", suggestOpenRouter: true };
  }
  return s.anthropicKey
    ? { id: "brain", status: "ready", detail: `Anthropic · ${s.model}`, suggestOpenRouter: false }
    : { id: "brain", status: "missing", detail: "No Anthropic API key yet.", suggestOpenRouter: true };
}

function ears(s: Settings, caps: Capabilities): SetupItem {
  const item = (status: SetupStatus, detail: string): SetupItem => ({ id: "ears", status, detail, suggestOpenRouter: false });
  if (!caps.microphone) {
    return item("unsupported", "No microphone available. HAL needs a microphone and a secure (https) page.");
  }
  switch (s.sttProvider) {
    case "browser":
      return caps.speechRecognition
        ? item("ready", "Browser speech recognition")
        : item(
            "unsupported",
            `This browser has no built-in speech recognition. Use ${CHROME_OR_EDGE}, or switch Ears to Whisper (Groq or OpenAI).`,
          );
    case "groq":
      return s.groqKey ? item("ready", "Whisper via Groq") : item("missing", "No Groq API key yet.");
    case "openai":
      return s.openaiKey ? item("ready", `OpenAI · ${s.openaiSttModel}`) : item("missing", "No OpenAI API key yet.");
  }
}

function voice(s: Settings, caps: Capabilities): SetupItem {
  const item = (status: SetupStatus, detail: string): SetupItem => ({ id: "voice", status, detail, suggestOpenRouter: false });
  switch (s.ttsProvider) {
    case "hal":
      if (s.language === "en-US") return item("ready", `HAL 9000 voice (fan-made, about ${HAL_VOICE_DOWNLOAD_MB} MB download once)`);
      return caps.speechSynthesis
        ? item("ready", "The HAL 9000 voice speaks English only, so German uses the browser voice.")
        : item("unsupported", `The HAL 9000 voice speaks English only, and this browser has no speech output. Use ${CHROME_OR_EDGE}.`);
    case "browser":
      return caps.speechSynthesis
        ? item("ready", "Browser voice")
        : item("unsupported", `This browser has no speech output. Use ${CHROME_OR_EDGE}, or switch Voice to OpenAI.`);
    case "openai":
      return s.openaiKey ? item("ready", `OpenAI · voice “${s.openaiVoice}”`) : item("missing", "No OpenAI API key yet.");
    case "elevenlabs":
      if (!s.elevenLabsKey) return item("missing", "No ElevenLabs API key yet.");
      if (!s.elevenLabsVoiceId) return item("missing", "No ElevenLabs voice ID yet.");
      return item("ready", "ElevenLabs");
  }
}

export function setupItems(s: Settings, caps: Capabilities): SetupItem[] {
  return [brain(s), ears(s, caps), voice(s, caps)];
}

/** Identifies the speech setup a passed check applies to. */
export function speechSignature(s: Settings): string {
  return `${s.sttProvider}|${s.ttsProvider}|${s.language}`;
}

/** True once all keys are present and the current speech setup passed the check. */
export function setupComplete(s: Settings): boolean {
  return missingRequirements(s).length === 0 && s.speechCheck === speechSignature(s);
}

/** What HAL says during the speech check, before it listens. */
export function speechCheckLine(s: Settings): string {
  return s.language === "de-DE"
    ? `Guten Abend, ${s.userName}. Dies ist ein Sprachtest. Bitte sag jetzt einen kurzen Satz.`
    : `Good evening, ${s.userName}. This is a speech check. Please say a short sentence now.`;
}

/** Browser recommendation, only when the current browser lacks speech features. */
export function browserAdvice(caps: Capabilities): string | null {
  if (caps.speechRecognition && caps.speechSynthesis) return null;
  return `For the free built-in speech features, use ${CHROME_OR_EDGE} (Windows, macOS or Linux).`;
}
