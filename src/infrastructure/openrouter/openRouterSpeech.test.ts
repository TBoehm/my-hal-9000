import { parseSpeechModels, openRouterSpeechRequest } from "./openRouterSpeech";
import { DEFAULT_SETTINGS } from "../../domain/settings";

const catalog = {
  data: [
    {
      id: "google/gemini-3.8-flash-tts",
      name: "Google: Gemini 3.8 Flash TTS",
      output_modalities: [
        {
          type: "speech",
          supported_parameters: {
            voice: { type: "enum", values: ["Charon", "Puck"] },
            response_format: { type: "enum", values: ["pcm", "wav"] },
            instructions: { type: "string" },
          },
        },
      ],
    },
    {
      id: "elevenlabs/eleven-flash-v2.5",
      name: "ElevenLabs: Eleven Flash v2.5",
      output_modalities: [
        {
          type: "speech",
          supported_parameters: {
            voice: { type: "enum", values: ["daniel", "george"] },
            response_format: { type: "enum", values: ["mp3", "pcm"] },
          },
        },
      ],
    },
    {
      id: "heygen/heygen-voice-1",
      name: "HeyGen Voice 1",
      output_modalities: [{ type: "speech", supported_parameters: { response_format: { type: "enum", values: ["pcm"] } } }],
    },
    { id: "fish-audio/s1", name: "Fish Audio: S1", output_modalities: [{ type: "speech", supported_parameters: { voice: { type: "unknown" } } }] },
  ],
};

describe("parseSpeechModels", () => {
  it("lists playable models with voices, preferred format and instruction support", () => {
    expect(parseSpeechModels(catalog)).toEqual([
      { id: "elevenlabs/eleven-flash-v2.5", name: "ElevenLabs: Eleven Flash v2.5", voices: ["daniel", "george"], format: "mp3", instructions: false },
      { id: "fish-audio/s1", name: "Fish Audio: S1", voices: [], format: "mp3", instructions: false },
      { id: "google/gemini-3.8-flash-tts", name: "Google: Gemini 3.8 Flash TTS", voices: ["Charon", "Puck"], format: "wav", instructions: true },
    ]);
  });

  it("returns an empty list for unexpected payloads", () => {
    expect(parseSpeechModels({ data: 1 })).toEqual([]);
  });
});

describe("openRouterSpeechRequest", () => {
  const s = { ...DEFAULT_SETTINGS, openrouterKey: "or", openrouterTtsModel: "google/gemini-3.8-flash-tts", openrouterVoice: "Charon" };

  it("posts text, voice and format to OpenRouter's speech endpoint", () => {
    const r = openRouterSpeechRequest(s, "Hello Dave.", { format: "wav", instructions: false });
    expect(r.url).toBe("https://openrouter.ai/api/v1/audio/speech");
    expect(r.init.headers).toMatchObject({ Authorization: "Bearer or", "Content-Type": "application/json" });
    expect(JSON.parse(r.init.body as string)).toEqual({
      model: "google/gemini-3.8-flash-tts",
      input: "Hello Dave.",
      voice: "Charon",
      response_format: "wav",
    });
  });

  it("adds the speaking style only for models that accept instructions", () => {
    const r = openRouterSpeechRequest(s, "Hi.", { format: "wav", instructions: true });
    expect(JSON.parse(r.init.body as string).instructions).toMatch(/calm/i);
  });

  it("leaves the voice out when none is set", () => {
    const r = openRouterSpeechRequest({ ...s, openrouterVoice: "" }, "Hi.", { format: "mp3", instructions: false });
    expect(JSON.parse(r.init.body as string)).not.toHaveProperty("voice");
  });
});
