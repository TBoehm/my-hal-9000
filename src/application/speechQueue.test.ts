import { SpeechQueue } from "./speechQueue";
import { FakeSynthesizer } from "./testFakes";

describe("SpeechQueue", () => {
  it("starts synthesizing every chunk immediately but plays them in order", async () => {
    const synth = new FakeSynthesizer({ prepareDelays: { eins: 30, zwei: 1 } });
    const q = new SpeechQueue(synth, new AbortController().signal);
    q.enqueue("eins");
    q.enqueue("zwei");
    expect(synth.prepared).toEqual(["eins", "zwei"]);
    await q.drain();
    expect(synth.played).toEqual(["eins", "zwei"]);
    expect(q.playedText).toBe("eins zwei");
  });

  it("notifies when the first chunk starts playing", async () => {
    const synth = new FakeSynthesizer();
    const onStart = vi.fn();
    const q = new SpeechQueue(synth, new AbortController().signal, onStart);
    q.enqueue("a");
    q.enqueue("b");
    await q.drain();
    expect(onStart).toHaveBeenCalledTimes(2);
    expect(onStart).toHaveBeenNthCalledWith(1, "a");
  });

  it("stops playing when aborted", async () => {
    const synth = new FakeSynthesizer({ playMs: 20 });
    const ac = new AbortController();
    const q = new SpeechQueue(synth, ac.signal);
    q.enqueue("a");
    q.enqueue("b");
    setTimeout(() => ac.abort(), 5);
    await q.drain();
    expect(synth.played).toEqual(["a"]);
    expect(q.playedText).toBe("a"); // started chunks count as spoken
  });

  it("skips chunks that fail to synthesize and records the error", async () => {
    const synth = new FakeSynthesizer({ failOn: ["kaputt"] });
    const q = new SpeechQueue(synth, new AbortController().signal);
    q.enqueue("gut");
    q.enqueue("kaputt");
    q.enqueue("auch gut");
    await q.drain();
    expect(synth.played).toEqual(["gut", "auch gut"]);
    expect(q.errors).toHaveLength(1);
  });
});
