export interface ModelOption {
  id: string;
  name: string;
}

export const OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models";

/** Turns the /models response into a sorted list of text-output models. */
export function parseModelList(json: unknown): ModelOption[] {
  const data = (json as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  return data
    .filter((m): m is { id: string; name?: unknown; architecture?: { output_modalities?: unknown } } =>
      Boolean(m) && typeof m.id === "string",
    )
    .filter((m) => {
      const out = m.architecture?.output_modalities;
      return !Array.isArray(out) || out.includes("text");
    })
    .map((m) => ({ id: m.id, name: typeof m.name === "string" ? m.name : m.id }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Fetches the public model list (no API key needed). */
export async function fetchOpenRouterModels(signal?: AbortSignal): Promise<ModelOption[]> {
  const response = await fetch(OPENROUTER_MODELS_URL, signal ? { signal } : {});
  if (!response.ok) throw new Error(`OpenRouter: cannot load models (${response.status}).`);
  return parseModelList(await response.json());
}

/** Maps OpenAI-style finish reasons to the stop reasons the app understands. */
export function mapStopReason(finish: string | undefined): string | null {
  switch (finish) {
    case undefined:
      return null;
    case "stop":
      return "end_turn";
    case "length":
      return "max_tokens";
    case "content_filter":
      return "refusal";
    default:
      return finish;
  }
}
