import type { Settings } from "../domain/settings";
import type { LanguageModel, ModelReply, ModelRequest } from "../application/ports";

/** Picks the language model provider the user configured, at call time. */
export class RoutingLanguageModel implements LanguageModel {
  constructor(
    private readonly settings: () => Settings,
    private readonly byProvider: Record<Settings["llmProvider"], LanguageModel>,
  ) {}

  reply(request: ModelRequest, signal: AbortSignal): Promise<ModelReply> {
    return this.byProvider[this.settings().llmProvider].reply(request, signal);
  }
}
