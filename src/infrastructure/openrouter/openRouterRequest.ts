import type { ContentBlock, Message } from "../../domain/conversation";
import type { Settings } from "../../domain/settings";

type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string | ContentPart[];
}

export interface OpenRouterRequest {
  model: string;
  stream: true;
  max_tokens: number;
  messages: ChatMessage[];
  reasoning: { effort: Settings["effort"]; exclude: true };
}

/**
 * Pure builder for an OpenAI-compatible chat completion on OpenRouter.
 * The conversation is kept in Anthropic format, so it is translated here.
 * Reasoning tokens are excluded: they would only delay speech.
 */
export function buildOpenRouterRequest(
  settings: Settings,
  system: string,
  messages: readonly Message[],
): OpenRouterRequest {
  return {
    model: settings.openrouterModel,
    stream: true,
    max_tokens: 8000,
    reasoning: { effort: settings.effort, exclude: true },
    messages: [{ role: "system", content: system }, ...messages.map(toChatMessage)],
  };
}

function toChatMessage(message: Message): ChatMessage {
  if (message.role === "assistant") {
    return { role: "assistant", content: textOf(message.content) };
  }
  if (typeof message.content === "string") return { role: "user", content: message.content };
  return { role: "user", content: message.content.flatMap(toPart) };
}

function textOf(blocks: readonly ContentBlock[]): string {
  return blocks
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("");
}

function toPart(block: ContentBlock): ContentPart[] {
  if (block.type === "text" && typeof block.text === "string") return [{ type: "text", text: block.text }];
  if (block.type === "image") {
    const source = block.source as { type?: string; media_type?: string; data?: string } | undefined;
    if (source?.type === "base64" && source.media_type && source.data) {
      return [{ type: "image_url", image_url: { url: `data:${source.media_type};base64,${source.data}` } }];
    }
  }
  return [];
}
