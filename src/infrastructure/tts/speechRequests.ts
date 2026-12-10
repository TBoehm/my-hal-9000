import type { Settings } from "../../domain/settings";

export interface HttpRequest {
  url: string;
  init: RequestInit & { headers: Record<string, string> };
}

export function openAiSpeechRequest(s: Settings, text: string): HttpRequest {
  return {
    url: "https://api.openai.com/v1/audio/speech",
    init: {
      method: "POST",
      headers: { Authorization: `Bearer ${s.openaiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini-tts",
        voice: s.openaiVoice,
        input: text,
        instructions: s.ttsInstructions,
        response_format: "mp3",
      }),
    },
  };
}

export function elevenLabsSpeechRequest(s: Settings, text: string): HttpRequest {
  const voice = encodeURIComponent(s.elevenLabsVoiceId);
  return {
    url: `https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128&optimize_streaming_latency=2`,
    init: {
      method: "POST",
      headers: { "xi-api-key": s.elevenLabsKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text,
        model_id: s.elevenLabsModel,
        language_code: s.language.slice(0, 2),
        // High stability = HAL's famously even, unemotional delivery.
        voice_settings: { stability: 0.85, similarity_boost: 0.8, style: 0, use_speaker_boost: true },
      }),
    },
  };
}
