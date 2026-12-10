import Anthropic from "@anthropic-ai/sdk";
import type { ContentBlock } from "../../domain/conversation";
import type { Settings } from "../../domain/settings";
import type { LanguageModel, ModelReply, ModelRequest } from "../../application/ports";
import { buildClaudeRequest, sanitizeAssistantContent, type RequestFeatures } from "./claudeRequest";

/**
 * Claude adapter: streams the reply via the official SDK directly from the
 * browser (the user's own key, never sent anywhere but api.anthropic.com).
 */
export class ClaudeLanguageModel implements LanguageModel {
  private client: Anthropic | null = null;
  private clientKey = "";
  private features: RequestFeatures = { allowFast: true, allowFallbacks: true };

  constructor(private readonly settings: () => Settings) {}

  async reply(request: ModelRequest, signal: AbortSignal): Promise<ModelReply> {
    try {
      return await this.stream(request, signal);
    } catch (error) {
      // Optional features (fast mode, fallbacks) may not be enabled for every
      // account. On a 400 that names them, retry once without and remember.
      if (
        error instanceof Anthropic.BadRequestError &&
        /speed|fast|fallback/i.test(error.message) &&
        (this.features.allowFast || this.features.allowFallbacks)
      ) {
        this.features = { allowFast: false, allowFallbacks: false };
        return this.stream(request, signal);
      }
      throw new Error(describeError(error), { cause: error });
    }
  }

  private async stream(request: ModelRequest, signal: AbortSignal): Promise<ModelReply> {
    const settings = this.settings();
    const params = buildClaudeRequest(settings, request.system, request.messages, this.features);
    const stream = this.getClient(settings.anthropicKey).beta.messages.stream(
      params as unknown as Anthropic.Beta.Messages.MessageCreateParamsStreaming,
      { signal },
    );
    stream.on("text", (delta) => request.onText(delta));
    const message = await stream.finalMessage();
    const content = sanitizeAssistantContent(message.content as unknown as ContentBlock[]);
    const text = message.content
      .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return { content, text, stopReason: message.stop_reason };
  }

  private getClient(apiKey: string): Anthropic {
    if (!this.client || this.clientKey !== apiKey) {
      this.client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 });
      this.clientKey = apiKey;
      this.features = { allowFast: true, allowFallbacks: true };
    }
    return this.client;
  }
}

function describeError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "Anthropic: API-Key ungültig (401).";
  if (error instanceof Anthropic.PermissionDeniedError) return "Anthropic: Zugriff verweigert (403).";
  if (error instanceof Anthropic.NotFoundError) return "Anthropic: Modell nicht gefunden (404).";
  if (error instanceof Anthropic.RateLimitError) return "Anthropic: Rate-Limit erreicht (429).";
  if (error instanceof Anthropic.BadRequestError) return `Anthropic: ${error.message}`;
  if (error instanceof Anthropic.APIConnectionError) return "Anthropic: Keine Verbindung zur API.";
  if (error instanceof Anthropic.APIError) return `Anthropic: ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}
