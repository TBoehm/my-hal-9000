import { buildOpenRouterRequest } from "./openRouterRequest";
import { DEFAULT_SETTINGS, type Settings } from "../../domain/settings";
import type { Message } from "../../domain/conversation";

const base: Settings = { ...DEFAULT_SETTINGS, llmProvider: "openrouter", openrouterKey: "k" };

describe("buildOpenRouterRequest", () => {
  it("builds a streaming chat completion with system prompt, model and reasoning effort", () => {
    const r = buildOpenRouterRequest({ ...base, effort: "medium" }, "SYS", [{ role: "user", content: "Hello" }]);
    expect(r.model).toBe("anthropic/claude-sonnet-5.5");
    expect(r.stream).toBe(true);
    expect(r.reasoning).toEqual({ effort: "medium", exclude: true });
    expect(r.max_tokens).toBeGreaterThanOrEqual(4096);
    expect(r.messages).toEqual([
      { role: "system", content: "SYS" },
      { role: "user", content: "Hello" },
    ]);
  });

  it("converts camera snapshots to data-URL image parts", () => {
    const messages: Message[] = [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "AAA" } },
          { type: "text", text: "is smiling" },
          { type: "text", text: "What do you see?" },
        ],
      },
    ];
    const r = buildOpenRouterRequest(base, "S", messages);
    expect(r.messages[1]).toEqual({
      role: "user",
      content: [
        { type: "image_url", image_url: { url: "data:image/jpeg;base64,AAA" } },
        { type: "text", text: "is smiling" },
        { type: "text", text: "What do you see?" },
      ],
    });
  });

  it("flattens assistant content to its text and drops non-text blocks", () => {
    const messages: Message[] = [
      { role: "user", content: "Hi" },
      {
        role: "assistant",
        content: [
          { type: "thinking", thinking: "", signature: "s" },
          { type: "text", text: "Good " },
          { type: "mcp_tool_use", id: "x" },
          { type: "text", text: "evening." },
        ],
      },
      { role: "user", content: "Again" },
    ];
    const r = buildOpenRouterRequest(base, "S", messages);
    expect(r.messages.slice(1)).toEqual([
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Good evening." },
      { role: "user", content: "Again" },
    ]);
  });
});
