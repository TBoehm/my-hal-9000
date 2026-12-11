import { transcriptionTarget, openRouterTranscriptionBody, audioFormat } from "./transcriptionClient";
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

  it("targets OpenRouter's JSON transcription endpoint", () => {
    const t = transcriptionTarget({
      ...DEFAULT_SETTINGS,
      sttProvider: "openrouter",
      openrouterKey: "or",
      language: "de-DE",
    });
    expect(t).toEqual({
      url: "https://openrouter.ai/api/v1/audio/transcriptions",
      key: "or",
      model: "openai/gpt-4o-mini-transcribe",
      language: "de",
      json: true,
    });
  });

  it("has no target for the browser recognizer", () => {
    expect(transcriptionTarget(DEFAULT_SETTINGS)).toBeNull();
  });
});

describe("openRouterTranscriptionBody", () => {
  it("sends base64 audio with its format and language", () => {
    const body = openRouterTranscriptionBody(
      { url: "u", key: "k", model: "openai/whisper-1", language: "en", json: true },
      "QUJD",
      "audio/webm;codecs=opus",
    );
    expect(body).toEqual({ model: "openai/whisper-1", language: "en", input_audio: { data: "QUJD", format: "webm" } });
  });
});

describe("audioFormat", () => {
  it("maps recorder MIME types to file formats", () => {
    expect(audioFormat("audio/webm;codecs=opus")).toBe("webm");
    expect(audioFormat("audio/mp4")).toBe("m4a");
    expect(audioFormat("audio/ogg;codecs=opus")).toBe("ogg");
    expect(audioFormat("")).toBe("webm");
  });
});
