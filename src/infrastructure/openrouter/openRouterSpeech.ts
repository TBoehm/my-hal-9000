import type { Settings } from "../../domain/settings";
import type { HttpRequest } from "../tts/speechRequests";

export const OPENROUTER_SPEECH_MODELS_URL = "https://openrouter.ai/api/v1/audio/speech/models";
export const OPENROUTER_TRANSCRIPTION_MODELS_URL = "https://openrouter.ai/api/v1/audio/transcriptions/models";

export interface SpeechOptions {
  /** Audio format the browser can decode (raw PCM is not offered). */
  format: "mp3" | "wav";
  /** Whether the model accepts free-text delivery instructions. */
  instructions: boolean;
}

export interface SpeechModel extends SpeechOptions {
  id: string;
  name: string;
  voices: string[];
}

interface RawParams {
  voice?: { values?: unknown };
  response_format?: { values?: unknown };
  instructions?: unknown;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Turns /audio/speech/models into the models the app can play. */
export function parseSpeechModels(json: unknown): SpeechModel[] {
  const data = (json as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  const models: SpeechModel[] = [];
  for (const m of data as { id?: unknown; name?: unknown; output_modalities?: unknown }[]) {
    if (!m || typeof m.id !== "string") continue;
    const outputs = Array.isArray(m.output_modalities) ? (m.output_modalities as { type?: string; supported_parameters?: RawParams }[]) : [];
    const params = outputs.find((o) => o.type === "speech")?.supported_parameters ?? {};
    const formats = params.response_format ? strings(params.response_format.values) : ["mp3"];
    const format = formats.includes("mp3") ? "mp3" : formats.includes("wav") ? "wav" : null;
    if (!format) continue;
    models.push({
      id: m.id,
      name: typeof m.name === "string" ? m.name : m.id,
      voices: strings(params.voice?.values),
      format,
      instructions: params.instructions !== undefined,
    });
  }
  return models.sort((a, b) => a.name.localeCompare(b.name));
}

export function openRouterSpeechRequest(s: Settings, text: string, options: SpeechOptions): HttpRequest {
  return {
    url: "https://openrouter.ai/api/v1/audio/speech",
    init: {
      method: "POST",
      headers: { Authorization: `Bearer ${s.openrouterKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: s.openrouterTtsModel,
        input: text,
        ...(s.openrouterVoice ? { voice: s.openrouterVoice } : {}),
        response_format: options.format,
        ...(options.instructions ? { instructions: s.ttsInstructions } : {}),
      }),
    },
  };
}

/** Loads the speech model catalog once and answers per-model options. */
export class OpenRouterSpeechCatalog {
  private models: Promise<SpeechModel[]> | null = null;

  list(): Promise<SpeechModel[]> {
    this.models ??= fetch(OPENROUTER_SPEECH_MODELS_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`OpenRouter: cannot load speech models (${r.status}).`);
        return r.json();
      })
      .then(parseSpeechModels)
      .catch((error: unknown) => {
        this.models = null;
        throw error;
      });
    return this.models;
  }

  async optionsFor(model: string): Promise<SpeechOptions> {
    try {
      const found = (await this.list()).find((m) => m.id === model);
      if (found) return { format: found.format, instructions: found.instructions };
    } catch {
      /* fall back to the safest defaults */
    }
    return { format: "mp3", instructions: false };
  }
}
