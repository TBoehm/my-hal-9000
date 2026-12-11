/** Splits a server-sent-events byte stream (as text) into `data:` payloads. */
export class SseLineParser {
  private buffer = "";

  push(chunk: string): string[] {
    this.buffer += chunk;
    const lines = this.buffer.split(/\r?\n/);
    this.buffer = lines.pop() ?? "";
    return lines.filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim());
  }
}

export interface StreamChunk {
  text: string;
  finish?: string;
  error?: string;
}

/** Reads one OpenRouter chat-completion chunk. Never throws. */
export function readChunk(payload: string): StreamChunk {
  if (payload === "[DONE]") return { text: "" };
  let json: unknown;
  try {
    json = JSON.parse(payload);
  } catch {
    return { text: "" };
  }
  const data = json as {
    error?: { message?: string };
    choices?: { delta?: { content?: unknown }; finish_reason?: unknown }[];
  };
  if (data.error) return { text: "", error: data.error.message ?? "Unknown error" };
  const choice = data.choices?.[0];
  const text = typeof choice?.delta?.content === "string" ? choice.delta.content : "";
  return typeof choice?.finish_reason === "string" ? { text, finish: choice.finish_reason } : { text };
}
