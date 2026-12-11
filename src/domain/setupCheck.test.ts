import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from "./settings";
import {
  browserAdvice,
  setupComplete,
  setupItems,
  speechCheckLine,
  speechSignature,
  type Capabilities,
} from "./setupCheck";

const ALL: Capabilities = { speechRecognition: true, speechSynthesis: true, microphone: true };
const settings = (patch: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, mcpServers: [], ...patch });
const item = (s: Settings, caps: Capabilities, id: "brain" | "ears" | "voice") =>
  setupItems(s, caps).find((i) => i.id === id)!;

describe("setupItems", () => {
  it("lists brain, ears and voice in that order", () => {
    expect(setupItems(settings({}), ALL).map((i) => i.id)).toEqual(["brain", "ears", "voice"]);
  });

  it("flags a missing language model key and suggests OpenRouter", () => {
    const brain = item(settings({ anthropicKey: "" }), ALL, "brain");
    expect(brain.status).toBe("missing");
    expect(brain.suggestOpenRouter).toBe(true);
    const or = item(settings({ llmProvider: "openrouter", openrouterKey: "" }), ALL, "brain");
    expect(or.status).toBe("missing");
    expect(or.suggestOpenRouter).toBe(true);
  });

  it("names the provider and model when the brain is configured", () => {
    const brain = item(settings({ llmProvider: "openrouter", openrouterKey: "k" }), ALL, "brain");
    expect(brain.status).toBe("ready");
    expect(brain.suggestOpenRouter).toBe(false);
    expect(brain.detail).toContain("anthropic/claude-sonnet-5.5");
  });

  it("marks browser speech recognition unsupported and recommends Chrome, Edge or Whisper", () => {
    const ears = item(settings({ sttProvider: "browser" }), { ...ALL, speechRecognition: false }, "ears");
    expect(ears.status).toBe("unsupported");
    expect(ears.detail).toMatch(/Chrome/);
    expect(ears.detail).toMatch(/Whisper/);
  });

  it("does not need browser recognition when Whisper is used", () => {
    const ears = item(settings({ sttProvider: "groq", groqKey: "g" }), { ...ALL, speechRecognition: false }, "ears");
    expect(ears.status).toBe("ready");
  });

  it("needs a microphone for any speech recognition", () => {
    const ears = item(settings({ sttProvider: "groq", groqKey: "g" }), { ...ALL, microphone: false }, "ears");
    expect(ears.status).toBe("unsupported");
  });

  it("asks for the speech provider keys", () => {
    expect(item(settings({ sttProvider: "groq" }), ALL, "ears").status).toBe("missing");
    expect(item(settings({ ttsProvider: "openai", openaiKey: "" }), ALL, "voice").status).toBe("missing");
    expect(item(settings({ ttsProvider: "elevenlabs", elevenLabsKey: "e" }), ALL, "voice").status).toBe("missing");
  });

  it("marks the browser voice unsupported without speech synthesis", () => {
    const voice = item(settings({ ttsProvider: "browser" }), { ...ALL, speechSynthesis: false }, "voice");
    expect(voice.status).toBe("unsupported");
  });

  it("is ready when everything is configured", () => {
    const s = settings({ anthropicKey: "a", sttProvider: "browser", ttsProvider: "browser" });
    expect(setupItems(s, ALL).every((i) => i.status === "ready")).toBe(true);
  });
});

describe("speech check bookkeeping", () => {
  const ready = settings({ anthropicKey: "a", sttProvider: "groq", groqKey: "g", openaiKey: "o" });

  it("is not complete until the speech check passed", () => {
    expect(setupComplete(ready)).toBe(false);
    expect(setupComplete({ ...ready, speechCheck: speechSignature(ready) })).toBe(true);
  });

  it("asks again when the speech setup changes", () => {
    const checked = { ...ready, speechCheck: speechSignature(ready) };
    expect(setupComplete({ ...checked, ttsProvider: "browser" })).toBe(false);
    expect(setupComplete({ ...checked, language: "de-DE" })).toBe(false);
  });

  it("is not complete while keys are missing", () => {
    const noKey = { ...ready, anthropicKey: "" };
    expect(setupComplete({ ...noKey, speechCheck: speechSignature(noKey) })).toBe(false);
  });

  it("keeps the stored check result through normalisation", () => {
    expect(normalizeSettings({ speechCheck: "groq|openai|en-US" }).speechCheck).toBe("groq|openai|en-US");
    expect(DEFAULT_SETTINGS.speechCheck).toBe("");
  });
});

describe("speechCheckLine", () => {
  it("greets the user and asks for a sentence in the speech language", () => {
    expect(speechCheckLine(settings({ userName: "Frank" }))).toMatch(/^Good evening, Frank\..*say/i);
    expect(speechCheckLine(settings({ userName: "Frank", language: "de-DE" }))).toMatch(/^Guten Abend, Frank\./);
  });
});

describe("browserAdvice", () => {
  it("recommends Chrome or Edge when speech features are missing", () => {
    expect(browserAdvice({ ...ALL, speechRecognition: false })).toMatch(/Chrome.*Edge/);
    expect(browserAdvice({ ...ALL, speechSynthesis: false })).toMatch(/Chrome.*Edge/);
  });

  it("stays quiet in a capable browser", () => {
    expect(browserAdvice(ALL)).toBeNull();
  });
});

describe("HAL voice in the system check", () => {
  it("is ready without a key and mentions the one-time download", () => {
    const voice = item(settings({ ttsProvider: "hal" }), ALL, "voice");
    expect(voice.status).toBe("ready");
    expect(voice.detail).toMatch(/HAL 9000 voice/);
    expect(voice.detail).toMatch(/MB/);
  });

  it("explains that German uses the browser voice", () => {
    const voice = item(settings({ ttsProvider: "hal", language: "de-DE" }), ALL, "voice");
    expect(voice.status).toBe("ready");
    expect(voice.detail).toMatch(/English only/);
    const none = item(settings({ ttsProvider: "hal", language: "de-DE" }), { ...ALL, speechSynthesis: false }, "voice");
    expect(none.status).toBe("unsupported");
  });
});
