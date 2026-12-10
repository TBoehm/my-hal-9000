import { openAiSpeechRequest, elevenLabsSpeechRequest } from "./speechRequests";
import { DEFAULT_SETTINGS } from "../../domain/settings";

describe("openAiSpeechRequest", () => {
  it("uses gpt-4o-mini-tts with HAL-style voice instructions", () => {
    const r = openAiSpeechRequest({ ...DEFAULT_SETTINGS, openaiKey: "o" }, "Hallo Dave.");
    expect(r.url).toBe("https://api.openai.com/v1/audio/speech");
    expect(r.init.headers).toMatchObject({ Authorization: "Bearer o", "Content-Type": "application/json" });
    const body = JSON.parse(r.init.body as string);
    expect(body).toMatchObject({ model: "gpt-4o-mini-tts", voice: "echo", input: "Hallo Dave.", response_format: "mp3" });
    expect(body.instructions).toMatch(/calm/i);
  });
});

describe("elevenLabsSpeechRequest", () => {
  it("targets the configured voice with a low-latency model", () => {
    const r = elevenLabsSpeechRequest(
      { ...DEFAULT_SETTINGS, elevenLabsKey: "e", elevenLabsVoiceId: "voice/1" },
      "Hallo.",
    );
    expect(r.url).toBe(
      "https://api.elevenlabs.io/v1/text-to-speech/voice%2F1?output_format=mp3_44100_128&optimize_streaming_latency=2",
    );
    expect(r.init.headers).toMatchObject({ "xi-api-key": "e" });
    const body = JSON.parse(r.init.body as string);
    expect(body).toMatchObject({ text: "Hallo.", model_id: "eleven_flash_v2_5", language_code: "en" });
    expect(body.voice_settings.stability).toBeGreaterThan(0.6);
  });
});
