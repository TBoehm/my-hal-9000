import { buildClaudeRequest, sanitizeAssistantContent } from "./claudeRequest";
import { DEFAULT_SETTINGS, type Settings } from "../../domain/settings";

const base: Settings = { ...DEFAULT_SETTINGS, anthropicKey: "k" };
const msgs = [{ role: "user" as const, content: "Hallo" }];

describe("buildClaudeRequest", () => {
  it("builds a streaming-friendly request with effort and auto caching", () => {
    const r = buildClaudeRequest(base, "SYS", msgs, { allowFast: true, allowFallbacks: true });
    expect(r.model).toBe("claude-opus-5-5");
    expect(r.system).toBe("SYS");
    expect(r.messages).toEqual(msgs);
    expect(r.output_config).toEqual({ effort: "low" });
    expect(r.cache_control).toEqual({ type: "ephemeral" });
    expect(r.max_tokens).toBeGreaterThanOrEqual(4096);
    expect(r).not.toHaveProperty("thinking");
  });

  it("enables server-side fallbacks for models that support them", () => {
    const r = buildClaudeRequest(base, "S", msgs, { allowFast: true, allowFallbacks: true });
    expect(r.fallbacks).toBe("default");
    expect(r.betas).toContain("server-side-fallback-2026-07-01");
    const haiku = buildClaudeRequest({ ...base, model: "claude-haiku-5-5" }, "S", msgs, {
      allowFast: true,
      allowFallbacks: true,
    });
    expect(haiku).not.toHaveProperty("fallbacks");
  });

  it("omits fallbacks and fast mode when disallowed (retry path)", () => {
    const r = buildClaudeRequest({ ...base, fastMode: true }, "S", msgs, { allowFast: false, allowFallbacks: false });
    expect(r).not.toHaveProperty("fallbacks");
    expect(r).not.toHaveProperty("speed");
  });

  it("requests fast mode only on Opus 5.5", () => {
    const fast = buildClaudeRequest({ ...base, fastMode: true }, "S", msgs, { allowFast: true, allowFallbacks: true });
    expect(fast.speed).toBe("fast");
    const sonnet = buildClaudeRequest({ ...base, fastMode: true, model: "claude-sonnet-5-5" }, "S", msgs, {
      allowFast: true,
      allowFallbacks: true,
    });
    expect(sonnet).not.toHaveProperty("speed");
  });

  it("wires enabled MCP servers via the MCP connector", () => {
    const r = buildClaudeRequest(
      {
        ...base,
        mcpServers: [
          { name: "notes", url: "https://notes.example/mcp", token: "secret", enabled: true },
          { name: "off", url: "https://off.example/mcp", token: "", enabled: false },
          { name: "open", url: "https://open.example/mcp", token: "", enabled: true },
        ],
      },
      "S",
      msgs,
      { allowFast: true, allowFallbacks: true },
    );
    expect(r.betas).toContain("mcp-client-2025-11-20");
    expect(r.mcp_servers).toEqual([
      { type: "url", name: "notes", url: "https://notes.example/mcp", authorization_token: "secret" },
      { type: "url", name: "open", url: "https://open.example/mcp" },
    ]);
    expect(r.tools).toEqual([
      { type: "mcp_toolset", mcp_server_name: "notes" },
      { type: "mcp_toolset", mcp_server_name: "open" },
    ]);
  });

  it("sends no MCP fields without servers", () => {
    const r = buildClaudeRequest(base, "S", msgs, { allowFast: true, allowFallbacks: true });
    expect(r).not.toHaveProperty("mcp_servers");
    expect(r).not.toHaveProperty("tools");
    expect(r.betas).not.toContain("mcp-client-2025-11-20");
  });
});

describe("sanitizeAssistantContent", () => {
  it("keeps content untouched without a fallback boundary", () => {
    const c = [{ type: "thinking", thinking: "", signature: "s" }, { type: "text", text: "hi" }];
    expect(sanitizeAssistantContent(c)).toEqual(c);
  });

  it("drops thinking and tool_use blocks before the last fallback block", () => {
    const c = [
      { type: "thinking", thinking: "", signature: "s" },
      { type: "text", text: "Teil eins" },
      { type: "tool_use", id: "t", name: "x", input: {} },
      { type: "fallback" },
      { type: "thinking", thinking: "", signature: "s2" },
      { type: "text", text: "Teil zwei" },
    ];
    expect(sanitizeAssistantContent(c).map((b) => b.type)).toEqual(["text", "fallback", "thinking", "text"]);
  });

  it("keeps paired server tool blocks but drops unpaired ones before the boundary", () => {
    const c = [
      { type: "mcp_tool_use", id: "a" },
      { type: "mcp_tool_result", tool_use_id: "a" },
      { type: "mcp_tool_use", id: "b" },
      { type: "fallback" },
    ];
    expect(sanitizeAssistantContent(c).map((b) => b.type)).toEqual(["mcp_tool_use", "mcp_tool_result", "fallback"]);
  });
});
