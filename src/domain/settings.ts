/** User configuration (pure data + validation). */
export const LLM_PROVIDERS = ["anthropic", "openrouter"] as const;
export const STT_PROVIDERS = ["browser", "openai", "groq"] as const;
export const TTS_PROVIDERS = ["openai", "elevenlabs", "piper", "browser"] as const;
/** Piper voices that run in the browser; "auto" picks one for the conversation language. */
export const PIPER_VOICES = [
  "auto",
  "de_DE-thorsten-medium",
  "de_DE-thorsten-high",
  "de_DE-karlsson-low",
  "en_GB-alan-medium",
  "en_US-ryan-high",
] as const;
export const EFFORTS = ["low", "medium", "high"] as const;
export const LANGUAGES = ["en-US", "de-DE"] as const;

export type LlmProvider = (typeof LLM_PROVIDERS)[number];
export type SttProvider = (typeof STT_PROVIDERS)[number];
export type TtsProvider = (typeof TTS_PROVIDERS)[number];
export type PiperVoice = (typeof PIPER_VOICES)[number];
export type Effort = (typeof EFFORTS)[number];
export type Language = (typeof LANGUAGES)[number];

export interface McpServer {
  name: string;
  url: string;
  token: string;
  enabled: boolean;
}

export interface Settings {
  // Brain
  llmProvider: LlmProvider;
  anthropicKey: string;
  model: string;
  effort: Effort;
  fastMode: boolean;
  openrouterKey: string;
  /** OpenRouter model slug, e.g. "anthropic/claude-sonnet-5.5". */
  openrouterModel: string;
  userName: string;
  language: Language;
  customInstructions: string;
  mcpServers: McpServer[];
  // Ears
  sttProvider: SttProvider;
  openaiKey: string;
  groqKey: string;
  openaiSttModel: string;
  silenceMs: number;
  micSensitivity: number;
  bargeIn: boolean;
  // Voice
  ttsProvider: TtsProvider;
  openaiVoice: string;
  ttsInstructions: string;
  elevenLabsKey: string;
  elevenLabsVoiceId: string;
  elevenLabsModel: string;
  browserVoice: string;
  piperVoice: PiperVoice;
  halFilter: boolean;
  pitch: number;
  greeting: boolean;
  // Eyes (camera)
  cameraEnabled: boolean;
  sendSnapshots: boolean;
  gestureInterrupt: boolean;
  /** Opacity of the camera reflection on HAL's lens (0 = off). */
  lensReflection: number;
  // Storage
  persistKeys: boolean;
}

export const DEFAULT_TTS_INSTRUCTIONS =
  "Voice: a calm, soft-spoken, gentle male voice of a highly sophisticated onboard computer. " +
  "Tone: perfectly even, polite, reassuring, faintly warm yet emotionless; never excited or hurried. " +
  "Pacing: slow, measured and deliberate, with small pauses between phrases. " +
  "Pronunciation: precise and crisp, every word clearly articulated.";

export const DEFAULT_OPENROUTER_MODEL = "anthropic/claude-sonnet-5.5";

export const DEFAULT_SETTINGS: Settings = {
  llmProvider: "anthropic",
  anthropicKey: "",
  model: "claude-opus-5-5",
  effort: "low",
  fastMode: false,
  openrouterKey: "",
  openrouterModel: DEFAULT_OPENROUTER_MODEL,
  userName: "Dave",
  language: "en-US",
  customInstructions: "",
  mcpServers: [],
  sttProvider: "browser",
  openaiKey: "",
  groqKey: "",
  openaiSttModel: "gpt-4o-mini-transcribe",
  silenceMs: 700,
  micSensitivity: 0.5,
  bargeIn: false,
  ttsProvider: "openai",
  openaiVoice: "echo",
  ttsInstructions: DEFAULT_TTS_INSTRUCTIONS,
  elevenLabsKey: "",
  elevenLabsVoiceId: "",
  elevenLabsModel: "eleven_flash_v2_5",
  browserVoice: "",
  piperVoice: "auto",
  halFilter: true,
  pitch: 0.94,
  greeting: true,
  cameraEnabled: false,
  sendSnapshots: false,
  gestureInterrupt: true,
  lensReflection: 0.18,
  persistKeys: true,
};

type Raw = Record<string, unknown>;

const str = (raw: Raw, key: keyof Settings, fallback: string): string =>
  typeof raw[key] === "string" ? (raw[key] as string).trim() : fallback;

const strOrDefault = (raw: Raw, key: keyof Settings, fallback: string): string =>
  str(raw, key, fallback) || fallback;

const bool = (raw: Raw, key: keyof Settings, fallback: boolean): boolean =>
  typeof raw[key] === "boolean" ? (raw[key] as boolean) : fallback;

const num = (raw: Raw, key: keyof Settings, fallback: number, min: number, max: number): number => {
  const v = raw[key];
  if (typeof v !== "number" || Number.isNaN(v)) return fallback;
  return Math.min(max, Math.max(min, v));
};

function oneOf<T extends string>(raw: Raw, key: keyof Settings, allowed: readonly T[], fallback: T): T {
  const v = raw[key];
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

function isHttpsUrl(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeMcpServers(value: unknown): McpServer[] {
  if (!Array.isArray(value)) return [];
  const used = new Set<string>();
  const result: McpServer[] = [];
  value.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") return;
    const e = entry as Raw;
    const url = typeof e.url === "string" ? e.url.trim() : "";
    if (!isHttpsUrl(url)) return;
    let name = slug(typeof e.name === "string" ? e.name : "") || `mcp-${index + 1}`;
    if (used.has(name)) {
      let n = 2;
      while (used.has(`${name}-${n}`)) n++;
      name = `${name}-${n}`;
    }
    used.add(name);
    result.push({
      name,
      url,
      token: typeof e.token === "string" ? e.token.trim() : "",
      enabled: typeof e.enabled === "boolean" ? e.enabled : true,
    });
  });
  return result;
}

export function normalizeSettings(input: unknown): Settings {
  if (!input || typeof input !== "object") return { ...DEFAULT_SETTINGS, mcpServers: [] };
  const raw = input as Raw;
  const d = DEFAULT_SETTINGS;
  return {
    llmProvider: oneOf(raw, "llmProvider", LLM_PROVIDERS, d.llmProvider),
    anthropicKey: str(raw, "anthropicKey", d.anthropicKey),
    model: strOrDefault(raw, "model", d.model),
    effort: oneOf(raw, "effort", EFFORTS, d.effort),
    fastMode: bool(raw, "fastMode", d.fastMode),
    openrouterKey: str(raw, "openrouterKey", d.openrouterKey),
    openrouterModel: strOrDefault(raw, "openrouterModel", d.openrouterModel),
    userName: strOrDefault(raw, "userName", d.userName),
    language: oneOf(raw, "language", LANGUAGES, d.language),
    customInstructions: str(raw, "customInstructions", d.customInstructions),
    mcpServers: normalizeMcpServers(raw.mcpServers),
    sttProvider: oneOf(raw, "sttProvider", STT_PROVIDERS, d.sttProvider),
    openaiKey: str(raw, "openaiKey", d.openaiKey),
    groqKey: str(raw, "groqKey", d.groqKey),
    openaiSttModel: strOrDefault(raw, "openaiSttModel", d.openaiSttModel),
    silenceMs: num(raw, "silenceMs", d.silenceMs, 300, 3000),
    micSensitivity: num(raw, "micSensitivity", d.micSensitivity, 0, 1),
    bargeIn: bool(raw, "bargeIn", d.bargeIn),
    ttsProvider: oneOf(raw, "ttsProvider", TTS_PROVIDERS, d.ttsProvider),
    openaiVoice: strOrDefault(raw, "openaiVoice", d.openaiVoice),
    ttsInstructions: strOrDefault(raw, "ttsInstructions", d.ttsInstructions),
    elevenLabsKey: str(raw, "elevenLabsKey", d.elevenLabsKey),
    elevenLabsVoiceId: str(raw, "elevenLabsVoiceId", d.elevenLabsVoiceId),
    elevenLabsModel: strOrDefault(raw, "elevenLabsModel", d.elevenLabsModel),
    browserVoice: str(raw, "browserVoice", d.browserVoice),
    piperVoice: oneOf(raw, "piperVoice", PIPER_VOICES, d.piperVoice),
    halFilter: bool(raw, "halFilter", d.halFilter),
    pitch: num(raw, "pitch", d.pitch, 0.8, 1),
    greeting: bool(raw, "greeting", d.greeting),
    cameraEnabled: bool(raw, "cameraEnabled", d.cameraEnabled),
    sendSnapshots: bool(raw, "sendSnapshots", d.sendSnapshots),
    gestureInterrupt: bool(raw, "gestureInterrupt", d.gestureInterrupt),
    lensReflection: num(raw, "lensReflection", d.lensReflection, 0, 0.5),
    persistKeys: bool(raw, "persistKeys", d.persistKeys),
  };
}

/** The Piper voice to use: the chosen one, or a calm male voice for the language. */
export function piperVoiceFor(s: Settings): Exclude<PiperVoice, "auto"> {
  if (s.piperVoice !== "auto") return s.piperVoice;
  return s.language === "de-DE" ? "de_DE-thorsten-medium" : "en_GB-alan-medium";
}

/** Human readable list of what is still missing before HAL can run. */
export function missingRequirements(s: Settings): string[] {
  const missing: string[] = [];
  if (s.llmProvider === "anthropic" && !s.anthropicKey) missing.push("Anthropic API key");
  if (s.llmProvider === "openrouter" && !s.openrouterKey) missing.push("OpenRouter API key");
  if (s.sttProvider === "openai" && !s.openaiKey) missing.push("OpenAI API key");
  if (s.sttProvider === "groq" && !s.groqKey) missing.push("Groq API key");
  if (s.ttsProvider === "openai" && !s.openaiKey && !missing.includes("OpenAI API key")) {
    missing.push("OpenAI API key");
  }
  if (s.ttsProvider === "elevenlabs") {
    if (!s.elevenLabsKey) missing.push("ElevenLabs API key");
    if (!s.elevenLabsVoiceId) missing.push("ElevenLabs voice ID");
  }
  return missing;
}

/** Keys that are secrets and may be kept out of persistent storage. */
export const SECRET_KEYS = ["anthropicKey", "openrouterKey", "openaiKey", "groqKey", "elevenLabsKey"] as const;
