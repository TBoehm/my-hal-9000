import { transcriptionTarget } from "./transcriptionClient";
import { DEFAULT_SETTINGS } from "../../domain/settings";

describe("transcriptionTarget", () => {
  it("targets OpenAI with the configured model", () => {
    const t = transcriptionTarget({ ...DEFAULT_SETTINGS, sttProvider: "openai", openaiKey: "o" });
    expect(t).toEqual({
      url: "https://api.openai.com/v1/audio/transcriptions",
      key: "o",
      model: "gpt-4o-mini-transcribe",
      language: "en",
    });
  });

  it("targets Groq with whisper-large-v3-turbo", () => {
    const t = transcriptionTarget({ ...DEFAULT_SETTINGS, sttProvider: "groq", groqKey: "g", language: "de-DE" });
    expect(t).toMatchObject({
      url: "https://api.groq.com/openai/v1/audio/transcriptions",
      key: "g",
      model: "whisper-large-v3-turbo",
      language: "de",
    });
  });

  it("has no target for the browser recognizer", () => {
    expect(transcriptionTarget(DEFAULT_SETTINGS)).toBeNull();
  });
});
