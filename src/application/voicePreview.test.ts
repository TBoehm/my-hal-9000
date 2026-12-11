import { VoicePreview, type PreviewStatus } from "./voicePreview";
import { FakeSynthesizer } from "./testFakes";

const clock = { now: () => Date.now(), every: (ms: number, cb: () => void) => {
  const id = setInterval(cb, ms);
  return () => clearInterval(id);
} };

describe("VoicePreview", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("reports the remaining time while the sample plays", async () => {
    const synth = new FakeSynthesizer({ playMs: 4000, durationSeconds: 4 });
    const statuses: PreviewStatus[] = [];
    const preview = new VoicePreview(synth, clock, (s) => statuses.push(s));

    const done = preview.play("hello");
    expect(statuses.at(-1)).toEqual({ phase: "preparing" });
    await vi.advanceTimersByTimeAsync(0);
    expect(statuses.at(-1)).toMatchObject({ phase: "playing", total: 4, remaining: 4, estimated: false });
    await vi.advanceTimersByTimeAsync(1500);
    expect(statuses.at(-1)).toMatchObject({ phase: "playing", total: 4 });
    expect((statuses.at(-1) as { remaining: number }).remaining).toBeCloseTo(2.5, 0);
    await vi.advanceTimersByTimeAsync(2500);

    await expect(done).resolves.toBe("finished");
    expect(statuses.at(-1)).toEqual({ phase: "idle" });
  });

  it("stops the running sample immediately when a new one starts", async () => {
    const synth = new FakeSynthesizer({ playMs: 4000, durationSeconds: 4 });
    const preview = new VoicePreview(synth, clock, () => {});

    const first = preview.play("old voice");
    await vi.advanceTimersByTimeAsync(1000);
    const second = preview.play("new voice");

    await expect(first).resolves.toBe("superseded");
    expect(synth.aborted).toEqual(["old voice"]);
    await vi.advanceTimersByTimeAsync(0);
    expect(synth.played).toEqual(["old voice", "new voice"]);
    await vi.advanceTimersByTimeAsync(4000);
    await expect(second).resolves.toBe("finished");
  });

  it("drops a sample that is still being prepared when a new one starts", async () => {
    const synth = new FakeSynthesizer({ prepareDelays: { slow: 500 }, playMs: 100 });
    const preview = new VoicePreview(synth, clock, () => {});

    const first = preview.play("slow");
    const second = preview.play("fast");
    await vi.advanceTimersByTimeAsync(1000);

    await expect(first).resolves.toBe("superseded");
    await expect(second).resolves.toBe("finished");
    expect(synth.played).toEqual(["fast"]);
  });

  it("can be stopped", async () => {
    const synth = new FakeSynthesizer({ playMs: 4000 });
    const statuses: PreviewStatus[] = [];
    const preview = new VoicePreview(synth, clock, (s) => statuses.push(s));

    const run = preview.play("hello");
    await vi.advanceTimersByTimeAsync(100);
    expect(preview.active).toBe(true);
    preview.stop();

    await expect(run).resolves.toBe("stopped");
    expect(preview.active).toBe(false);
    expect(statuses.at(-1)).toEqual({ phase: "idle" });
  });

  it("shows no countdown when the length is unknown", async () => {
    const synth = new FakeSynthesizer({ playMs: 1000 });
    const statuses: PreviewStatus[] = [];
    const preview = new VoicePreview(synth, clock, (s) => statuses.push(s));

    const run = preview.play("hello");
    await vi.advanceTimersByTimeAsync(0);
    expect(statuses.at(-1)).toEqual({ phase: "playing", total: null, remaining: null, estimated: false });
    await vi.advanceTimersByTimeAsync(1000);
    await run;
  });

  it("passes synthesis errors on and goes back to idle", async () => {
    const synth = new FakeSynthesizer({ failOn: ["broken"] });
    const statuses: PreviewStatus[] = [];
    const preview = new VoicePreview(synth, clock, (s) => statuses.push(s));

    const run = preview.play("broken");
    const assertion = expect(run).rejects.toThrow("cannot synthesize broken");
    await vi.advanceTimersByTimeAsync(0);
    await assertion;
    expect(statuses.at(-1)).toEqual({ phase: "idle" });
  });
});
