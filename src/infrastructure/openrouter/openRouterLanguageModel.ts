import type { ContentBlock } from "../../domain/conversation";
import type { Settings } from "../../domain/settings";
import type { LanguageModel, ModelReply, ModelRequest } from "../../application/ports";
import { buildOpenRouterRequest } from "./openRouterRequest";
import { readChunk, SseLineParser } from "./openRouterStream";
import { mapStopReason } from "./openRouterModels";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

/**
 * OpenRouter adapter: streams an OpenAI-compatible chat completion directly
 * from the browser with the user's own key.
 */
export class OpenRouterLanguageModel implements LanguageModel {
  constructor(private readonly settings: () => Settings) {}

  async reply(request: ModelRequest, signal: AbortSignal): Promise<ModelReply> {
    const settings = this.settings();
    const body = buildOpenRouterRequest(settings, request.system, request.messages);
    const response = await fetch(ENDPOINT, {
      method: "POST",
      signal,
      headers: {
        Authorization: `Bearer ${settings.openrouterKey}`,
        "Content-Type": "application/json",
        // Optional app attribution on openrouter.ai.
        "HTTP-Referer": location.origin,
        "X-Title": "HAL 9000",
      },
      body: JSON.stringify(body),
    });
    if (!response.ok || !response.body) throw new Error(await describeHttpError(response));

    const parser = new SseLineParser();
    const decoder = new TextDecoder();
    const reader = response.body.getReader();
    let text = "";
    let finish: string | undefined;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      for (const payload of parser.push(decoder.decode(value, { stream: true }))) {
        const chunk = readChunk(payload);
        if (chunk.error) throw new Error(`OpenRouter: ${chunk.error}`);
        if (chunk.text) {
          text += chunk.text;
          request.onText(chunk.text);
        }
        if (chunk.finish) finish = chunk.finish;
      }
    }
    const content: ContentBlock[] = text ? [{ type: "text", text }] : [];
    return { content, text, stopReason: mapStopReason(finish) };
  }
}

async function describeHttpError(response: Response): Promise<string> {
  let detail = "";
  try {
    const json = (await response.json()) as { error?: { message?: string } };
    detail = json.error?.message ?? "";
  } catch {
    /* body was not JSON */
  }
  switch (response.status) {
    case 401:
      return "OpenRouter: invalid API key (401).";
    case 402:
      return "OpenRouter: not enough credits (402).";
    case 404:
      return `OpenRouter: model not found (404)${detail ? ` – ${detail}` : ""}.`;
    case 429:
      return "OpenRouter: rate limit reached (429).";
    default:
      return `OpenRouter: ${detail || `request failed (${response.status})`}`;
  }
}
