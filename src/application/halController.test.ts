import { HalController, type HalState } from "./halController";
import { FakeLanguageModel, FakeRecognizer, FakeSynthesizer, FakeObserver } from "./testFakes";
import { DEFAULT_SETTINGS } from "../domain/settings";

function setup(opts: { utterances?: (string | null)[]; replies?: string[][]; observer?: FakeObserver } = {}) {
  const recognizer = new FakeRecognizer(opts.utterances ?? ["Hallo HAL"]);
  const llm = new FakeLanguageModel(opts.replies ?? [["Guten Abend, ", "Dave. ", "Wie geht es?"]]);
  const synth = new FakeSynthesizer();
  const states: HalState[] = [];
  const transcript: string[] = [];
  const errors: string[] = [];
  const controller = new HalController({
    recognizer,
    languageModel: llm,
    synthesizer: synth,
    observer: opts.observer,
    settings: () => ({ ...DEFAULT_SETTINGS, greeting: false }),
    now: () => new Date("2026-12-10T12:00:00Z"),
    events: {
      onState: (s) => states.push(s),
      onTranscript: (role, text) => transcript.push(`${role}: ${text}`),
      onError: (e) => errors.push(e),
    },
  });
  return { controller, recognizer, llm, synth, states, transcript, errors };
}

describe("HalController", () => {
  it("runs a full listen → think → speak cycle", async () => {
    const t = setup();
    await t.controller.start();
    await t.recognizer.exhausted;
    t.controller.stop();
    expect(t.synth.played).toEqual(["Guten Abend, Dave.", "Wie geht es?"]);
    expect(t.transcript).toEqual(["user: Hallo HAL", "hal: Guten Abend, Dave. Wie geht es?"]);
    expect(t.states).toEqual(expect.arrayContaining(["listening", "thinking", "speaking", "off"]));
    expect(t.states.indexOf("thinking")).toBeLessThan(t.states.indexOf("speaking"));
  });

  it("sends the system prompt and the history to the model", async () => {
    const t = setup();
    await t.controller.start();
    await t.recognizer.exhausted;
    t.controller.stop();
    const req = t.llm.requests[0]!;
    expect(req.system).toMatch(/HAL 9000/);
    expect(req.messages).toEqual([{ role: "user", content: "Hallo HAL" }]);
    expect(t.controller.history).toHaveLength(2);
  });

  it("ignores empty or hallucinated transcripts", async () => {
    const t = setup({ utterances: [null, "Untertitel der Amara.org-Community", "Hallo"] });
    await t.controller.start();
    await t.recognizer.exhausted;
    t.controller.stop();
    expect(t.llm.requests).toHaveLength(1);
  });

  it("interrupt stops speaking and records the partial answer", async () => {
    const t = setup({ replies: [["Satz eins. ", "Satz zwei. ", "Satz drei."]] });
    t.synth.playMs = 30;
    t.synth.onPlay = (text) => {
      if (text === "Satz eins.") setTimeout(() => t.controller.interrupt(), 5);
    };
    await t.controller.start();
    await t.recognizer.exhausted;
    t.controller.stop();
    expect(t.synth.played).toEqual(["Satz eins."]);
    const last = t.controller.history.at(-1)!;
    expect(last.role).toBe("assistant");
    expect(JSON.stringify(last.content)).toMatch(/unterbrochen/);
  });

  it("speaks a polite refusal when the model refuses", async () => {
    const t = setup();
    t.llm.stopReason = "refusal";
    await t.controller.start();
    await t.recognizer.exhausted;
    t.controller.stop();
    expect(t.synth.played.at(-1)).toMatch(/fürchte, das kann ich nicht tun/);
    expect(t.controller.history).toHaveLength(0);
  });

  it("reports model errors and keeps listening", async () => {
    const t = setup({ utterances: ["eins", "zwei"], replies: [["ok."]] });
    t.llm.failNext = new Error("401 invalid x-api-key");
    await t.controller.start();
    await t.recognizer.exhausted;
    t.controller.stop();
    expect(t.errors[0]).toMatch(/401/);
    expect(t.llm.requests).toHaveLength(2);
    expect(t.controller.history).toHaveLength(2);
  });

  it("attaches camera observations to the user message", async () => {
    const observer = new FakeObserver("Kamera-Beobachtung: Der Nutzer lächelt.", {
      mediaType: "image/jpeg",
      data: "abc",
    });
    const t = setup({ observer });
    await t.controller.start();
    await t.recognizer.exhausted;
    t.controller.stop();
    expect(t.llm.requests[0]!.messages[0]).toEqual({
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "abc" } },
        { type: "text", text: "Kamera-Beobachtung: Der Nutzer lächelt." },
        { type: "text", text: "Hallo HAL" },
      ],
    });
  });

  it("stop() ends the loop and switches off", async () => {
    const t = setup({ utterances: [] });
    await t.controller.start();
    t.controller.stop();
    expect(t.states.at(-1)).toBe("off");
    expect(t.controller.state).toBe("off");
  });

  it("gives up after repeated recognizer failures", async () => {
    const t = setup({ utterances: [] });
    t.recognizer.alwaysFail = new Error("not-allowed");
    await t.controller.start();
    await t.recognizer.exhausted;
    await vi.waitFor(() => expect(t.controller.state).toBe("off"));
    expect(t.errors.length).toBeGreaterThanOrEqual(1);
  });
});
