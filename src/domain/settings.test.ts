import { DEFAULT_SETTINGS, normalizeSettings, missingRequirements } from "./settings";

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
