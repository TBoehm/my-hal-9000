import type { Settings } from "../../domain/settings";

export interface TranscriptionTarget {
  url: string;
  key: string;
  model: string;
  language: string;
  /** OpenRouter takes base64 audio in a JSON body instead of multipart. */
  json?: true;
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
    case "openrouter":
      return {
        url: "https://openrouter.ai/api/v1/audio/transcriptions",
        key: s.openrouterKey,
        model: s.openrouterSttModel,
        language,
        json: true,
      };
    default:
      return null;
  }
}

/** File format of a MediaRecorder MIME type. */
export function audioFormat(mimeType: string): "m4a" | "ogg" | "webm" {
  return mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
}

export function openRouterTranscriptionBody(target: TranscriptionTarget, base64: string, mimeType: string) {
  return { model: target.model, language: target.language, input_audio: { data: base64, format: audioFormat(mimeType) } };
}

/** Sends recorded audio to an OpenAI-compatible (or OpenRouter) transcription endpoint. */
export async function transcribe(target: TranscriptionTarget, audio: Blob, signal: AbortSignal): Promise<string> {
  let body: BodyInit;
  const headers: Record<string, string> = { Authorization: `Bearer ${target.key}` };
  if (target.json) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(openRouterTranscriptionBody(target, await toBase64(audio), audio.type));
  } else {
    const form = new FormData();
    form.append("file", audio, `speech.${audioFormat(audio.type)}`);
    form.append("model", target.model);
    form.append("language", target.language);
    form.append("response_format", "json");
    body = form;
  }
  const res = await fetch(target.url, { method: "POST", headers, body, signal });
  if (!res.ok) throw new Error(`Transcription failed (${res.status}): ${await safeText(res)}`);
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

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
