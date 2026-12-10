import type { ContentBlock, Message } from "../../domain/conversation";
import type { Settings } from "../../domain/settings";

export const MCP_BETA = "mcp-client-2025-11-20";
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

/** Models that accept `fallbacks: "default"` (server-side refusal fallback). */
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1"]);
/** Models with fast mode on the Claude API without a research-preview beta. */
const FAST_MODELS = new Set(["claude-opus-5-5", "claude-fable-5-2"]);

export interface RequestFeatures {
  allowFast: boolean;
  allowFallbacks: boolean;
}

export interface ClaudeRequest {
  model: string;
  max_tokens: number;
  system: string;
  messages: Message[];
  output_config: { effort: string };
  cache_control: { type: "ephemeral" };
  betas: string[];
  fallbacks?: "default";
  speed?: "fast";
  mcp_servers?: { type: "url"; name: string; url: string; authorization_token?: string }[];
  tools?: { type: "mcp_toolset"; mcp_server_name: string }[];
}

/**
 * Pure request builder. Thinking is left at the model default (adaptive);
 * effort is the latency lever – "low" keeps voice replies snappy.
 */
export function buildClaudeRequest(
  settings: Settings,
  system: string,
  messages: readonly Message[],
  features: RequestFeatures,
): ClaudeRequest {
  const request: ClaudeRequest = {
    model: settings.model,
    max_tokens: 8000,
    system,
    messages: [...messages],
    output_config: { effort: settings.effort },
    cache_control: { type: "ephemeral" },
    betas: [],
  };

  if (features.allowFallbacks && FALLBACK_MODELS.has(settings.model)) {
    request.fallbacks = "default";
    request.betas.push(FALLBACK_BETA);
  }
  if (features.allowFast && settings.fastMode && FAST_MODELS.has(settings.model)) {
    request.speed = "fast";
  }

  const servers = settings.mcpServers.filter((s) => s.enabled);
  if (servers.length > 0) {
    request.betas.push(MCP_BETA);
    request.mcp_servers = servers.map((s) => ({
      type: "url" as const,
      name: s.name,
      url: s.url,
      ...(s.token ? { authorization_token: s.token } : {}),
    }));
    request.tools = servers.map((s) => ({ type: "mcp_toolset" as const, mcp_server_name: s.name }));
  }
  return request;
}

const DROP_BEFORE_FALLBACK = new Set(["thinking", "redacted_thinking", "tool_use"]);
const SERVER_TOOL_PAIRS: Record<string, string> = {
  server_tool_use: "server_tool_result",
  mcp_tool_use: "mcp_tool_result",
};

/**
 * After a mid-stream server-side fallback, blocks before the last `fallback`
 * block must not be echoed back if they are thinking/tool_use or unpaired
 * server tool calls. Text and paired server tool blocks are kept.
 */
export function sanitizeAssistantContent(content: ContentBlock[]): ContentBlock[] {
  const boundary = content.map((b) => b.type).lastIndexOf("fallback");
  if (boundary < 0) return content;
  const resultIds = new Set(
    content
      .slice(0, boundary)
      .filter((b) => Object.values(SERVER_TOOL_PAIRS).includes(b.type))
      .map((b) => b.tool_use_id as string),
  );
  return content.filter((block, i) => {
    if (i >= boundary) return true;
    if (DROP_BEFORE_FALLBACK.has(block.type)) return false;
    if (block.type in SERVER_TOOL_PAIRS) return resultIds.has(block.id as string);
    return true;
  });
}
