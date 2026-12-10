import { Conversation } from "./conversation";

describe("Conversation", () => {
  it("starts empty", () => {
    expect(new Conversation().messages).toEqual([]);
  });

  it("records a full turn", () => {
    const c = new Conversation();
    c.addUser("Hallo");
    c.completeAssistant([{ type: "text", text: "Hallo Dave." }]);
    expect(c.messages).toEqual([
      { role: "user", content: "Hallo" },
      { role: "assistant", content: [{ type: "text", text: "Hallo Dave." }] },
    ]);
  });

  it("merges consecutive user utterances so roles keep alternating", () => {
    const c = new Conversation();
    c.addUser("Hallo");
    c.addUser("bist du da?");
    expect(c.messages).toEqual([{ role: "user", content: "Hallo bist du da?" }]);
  });

  it("keeps what was said before an interruption", () => {
    const c = new Conversation();
    c.addUser("Erzähl was");
    c.interruptAssistant("Es war einmal");
    expect(c.messages[1]).toEqual({
      role: "assistant",
      content: [{ type: "text", text: "Es war einmal … [interrupted by the user]" }],
    });
  });

  it("drops the pending user turn when interrupted before any speech", () => {
    const c = new Conversation();
    c.addUser("Erzähl was");
    c.interruptAssistant("");
    expect(c.messages).toEqual([]);
  });

  it("discards a failed turn", () => {
    const c = new Conversation();
    c.addUser("a");
    c.completeAssistant([{ type: "text", text: "b" }]);
    c.addUser("c");
    c.discardPendingTurn();
    expect(c.messages).toHaveLength(2);
  });

  it("returns a defensive copy of the history", () => {
    const c = new Conversation();
    c.addUser("a");
    const copy = c.messages as unknown[];
    copy.push("x");
    expect(c.messages).toHaveLength(1);
  });

  it("reset clears everything", () => {
    const c = new Conversation();
    c.addUser("a");
    c.reset();
    expect(c.messages).toEqual([]);
  });
});
