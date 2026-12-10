import type { Settings } from "../../domain/settings";

export interface TranscriptionTarget {
  url: string;
  key: string;
  model: string;
  language: string;
}

export function transcriptionTarget(s: Settings): TranscriptionTarget | null {
  const language = s.language.slice(0, 2);
  switch (s.sttProvider) {
    case "openai":
      return { url: "https://api.openai.com/v1/audio/transcriptions", key: s.openaiKey, model: s.openaiSttModel, language };
    case "groq":
      return {
        url: "https://api.groq.com/openai/v1/audio/transcriptions",
        key: s.groqKey,
        model: "whisper-large-v3-turbo",
        language,
      };
    default:
      return null;
  }
}

/** Sends recorded audio to an OpenAI-compatible transcription endpoint. */
export async function transcribe(target: TranscriptionTarget, audio: Blob, signal: AbortSignal): Promise<string> {
  const ext = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
  const form = new FormData();
  form.append("file", audio, `speech.${ext}`);
  form.append("model", target.model);
  form.append("language", target.language);
  form.append("response_format", "json");
  const res = await fetch(target.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${target.key}` },
    body: form,
    signal,
  });
  if (!res.ok) throw new Error(`Transkription fehlgeschlagen (${res.status}): ${await safeText(res)}`);
  const json = (await res.json()) as { text?: string };
  return json.text ?? "";
}

export async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 200);
  } catch {
    return res.statusText;
  }
}
