import { isVisible } from "./settingsLayout";

describe("isVisible", () => {
  const values = { llmProvider: "openrouter", sttProvider: "groq", ttsProvider: "openai" };

  it("shows elements without a rule", () => {
    expect(isVisible("", values)).toBe(true);
  });

  it("matches one of several allowed values", () => {
    expect(isVisible("llmProvider=openrouter", values)).toBe(true);
    expect(isVisible("llmProvider=anthropic", values)).toBe(false);
    expect(isVisible("sttProvider=openai,groq", values)).toBe(true);
  });

  it("is visible when any of several space-separated conditions holds", () => {
    expect(isVisible("sttProvider=openai ttsProvider=openai", values)).toBe(true);
    expect(isVisible("sttProvider=openai ttsProvider=browser", values)).toBe(false);
  });
});
