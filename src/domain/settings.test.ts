import { DEFAULT_SETTINGS, effectivePitch, effectiveTtsProvider, normalizeSettings, missingRequirements, SECRET_KEYS } from "./settings";

describe("normalizeSettings", () => {
  it("returns defaults for garbage input", () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings("nope")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid values and fills in missing ones", () => {
    const s = normalizeSettings({ anthropicKey: " sk-ant-x ", model: "claude-haiku-5-5" });
    expect(s.anthropicKey).toBe("sk-ant-x");
    expect(s.model).toBe("claude-haiku-5-5");
    expect(s.sttProvider).toBe(DEFAULT_SETTINGS.sttProvider);
  });

  it("rejects unknown enum values", () => {
    const s = normalizeSettings({ sttProvider: "telepathy", effort: "ultra", ttsProvider: 3 });
    expect(s.sttProvider).toBe(DEFAULT_SETTINGS.sttProvider);
    expect(s.effort).toBe(DEFAULT_SETTINGS.effort);
    expect(s.ttsProvider).toBe(DEFAULT_SETTINGS.ttsProvider);
  });

  it("clamps numeric values", () => {
    const s = normalizeSettings({ silenceMs: 5, pitch: 9, lensReflection: 3 });
    expect(s.silenceMs).toBe(300);
    expect(s.pitch).toBe(1);
    expect(s.lensReflection).toBe(0.5);
  });

  it("defaults to Anthropic as the LLM provider with a sensible OpenRouter model", () => {
    expect(DEFAULT_SETTINGS.llmProvider).toBe("anthropic");
    expect(DEFAULT_SETTINGS.openrouterModel).toBe("anthropic/claude-sonnet-5.5");
  });

  it("keeps OpenRouter settings and falls back for unknown providers", () => {
    const s = normalizeSettings({ llmProvider: "openrouter", openrouterKey: " sk-or-x ", openrouterModel: " openai/gpt-6-luna " });
    expect(s.llmProvider).toBe("openrouter");
    expect(s.openrouterKey).toBe("sk-or-x");
    expect(s.openrouterModel).toBe("openai/gpt-6-luna");
    const bad = normalizeSettings({ llmProvider: "skynet", openrouterModel: "" });
    expect(bad.llmProvider).toBe("anthropic");
    expect(bad.openrouterModel).toBe(DEFAULT_SETTINGS.openrouterModel);
  });

  it("treats the OpenRouter key as a secret", () => {
    expect(SECRET_KEYS).toContain("openrouterKey");
  });

  it("defaults to English", () => {
    expect(DEFAULT_SETTINGS.language).toBe("en-US");
  });

  it("enables a subtle lens reflection by default", () => {
    expect(DEFAULT_SETTINGS.lensReflection).toBeGreaterThan(0);
    expect(DEFAULT_SETTINGS.lensReflection).toBeLessThanOrEqual(0.25);
  });

  it("sanitises MCP servers", () => {
    const s = normalizeSettings({
      mcpServers: [
        { name: "My Tools!", url: "https://example.com/mcp", token: "t" },
        { name: "bad", url: "javascript:alert(1)" },
        { name: "", url: "https://x.example/mcp" },
        "junk",
      ],
    });
    expect(s.mcpServers).toEqual([
      { name: "my-tools", url: "https://example.com/mcp", token: "t", enabled: true },
      { name: "mcp-3", url: "https://x.example/mcp", token: "", enabled: true },
    ]);
  });

  it("deduplicates MCP server names", () => {
    const s = normalizeSettings({
      mcpServers: [
        { name: "a", url: "https://a.example/mcp" },
        { name: "a", url: "https://b.example/mcp" },
      ],
    });
    expect(s.mcpServers.map((m) => m.name)).toEqual(["a", "a-2"]);
  });
});

describe("missingRequirements", () => {
  it("requires an Anthropic key", () => {
    expect(missingRequirements(DEFAULT_SETTINGS)).toContain("Anthropic API key");
  });

  it("requires the OpenRouter key instead of the Anthropic key when OpenRouter is chosen", () => {
    const s = { ...DEFAULT_SETTINGS, llmProvider: "openrouter" as const, sttProvider: "browser" as const, ttsProvider: "browser" as const };
    expect(missingRequirements(s)).toEqual(["OpenRouter API key"]);
    expect(missingRequirements({ ...s, openrouterKey: "k" })).toEqual([]);
  });

  it("requires provider keys only for the chosen providers", () => {
    const base = { ...DEFAULT_SETTINGS, anthropicKey: "k" };
    expect(missingRequirements({ ...base, sttProvider: "browser", ttsProvider: "browser" })).toEqual([]);
    expect(missingRequirements({ ...base, sttProvider: "openai", ttsProvider: "browser" })).toEqual([
      "OpenAI API key",
    ]);
    expect(missingRequirements({ ...base, sttProvider: "groq", ttsProvider: "elevenlabs" })).toEqual([
      "Groq API key",
      "ElevenLabs API key",
      "ElevenLabs voice ID",
    ]);
  });
});

describe("HAL voice", () => {
  it("is the default voice and needs no key", () => {
    expect(DEFAULT_SETTINGS.ttsProvider).toBe("hal");
    expect(missingRequirements({ ...DEFAULT_SETTINGS, anthropicKey: "a" })).toEqual([]);
  });

  it("speaks English only; other languages use the browser voice", () => {
    expect(effectiveTtsProvider({ ...DEFAULT_SETTINGS, language: "en-US" })).toBe("hal");
    expect(effectiveTtsProvider({ ...DEFAULT_SETTINGS, language: "de-DE" })).toBe("browser");
    expect(effectiveTtsProvider({ ...DEFAULT_SETTINGS, ttsProvider: "openai", language: "de-DE" })).toBe("openai");
  });

  it("maps the removed Piper option to the HAL voice", () => {
    expect(normalizeSettings({ ttsProvider: "piper" }).ttsProvider).toBe("hal");
  });
});

describe("effectivePitch", () => {
  it("plays the HAL voice at its natural pitch", () => {
    expect(effectivePitch({ ...DEFAULT_SETTINGS, ttsProvider: "hal", pitch: 0.9 })).toBe(1);
    expect(effectivePitch({ ...DEFAULT_SETTINGS, ttsProvider: "openai", pitch: 0.9 })).toBe(0.9);
    expect(effectivePitch({ ...DEFAULT_SETTINGS, ttsProvider: "hal", language: "de-DE", pitch: 0.9 })).toBe(0.9);
  });
});
