/**
 * Conversation history in Anthropic Messages format (provider-neutral shape:
 * plain role/content objects). Guarantees alternating user/assistant roles.
 */
export type ContentBlock = { type: string; [key: string]: unknown };
export interface UserMessage {
  role: "user";
  content: string | ContentBlock[];
}
export interface AssistantMessage {
  role: "assistant";
  content: ContentBlock[];
}
export type Message = UserMessage | AssistantMessage;

export const INTERRUPTED_SUFFIX = " … [vom Nutzer unterbrochen]";

export class Conversation {
  private history: Message[] = [];

  get messages(): readonly Message[] {
    return [...this.history];
  }

  get hasPendingUserTurn(): boolean {
    return this.history.at(-1)?.role === "user";
  }

  addUser(content: string | ContentBlock[]): void {
    const last = this.history.at(-1);
    if (last?.role === "user") {
      last.content = mergeUserContent(last.content, content);
      return;
    }
    this.history.push({ role: "user", content });
  }

  completeAssistant(content: ContentBlock[]): void {
    if (!this.hasPendingUserTurn) return;
    if (content.length === 0) {
      this.discardPendingTurn();
      return;
    }
    this.history.push({ role: "assistant", content });
  }

  interruptAssistant(spokenSoFar: string): void {
    if (!this.hasPendingUserTurn) return;
    const text = spokenSoFar.trim();
    if (!text) {
      this.discardPendingTurn();
      return;
    }
    this.history.push({ role: "assistant", content: [{ type: "text", text: text + INTERRUPTED_SUFFIX }] });
  }

  discardPendingTurn(): void {
    if (this.hasPendingUserTurn) this.history.pop();
  }

  reset(): void {
    this.history = [];
  }
}

function toBlocks(content: string | ContentBlock[]): ContentBlock[] {
  return typeof content === "string" ? [{ type: "text", text: content }] : content;
}

function mergeUserContent(
  a: string | ContentBlock[],
  b: string | ContentBlock[],
): string | ContentBlock[] {
  if (typeof a === "string" && typeof b === "string") return `${a} ${b}`;
  return [...toBlocks(a), ...toBlocks(b)];
}
