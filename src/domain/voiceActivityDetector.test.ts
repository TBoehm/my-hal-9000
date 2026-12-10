import { VoiceActivityDetector } from "./voiceActivityDetector";

const opts = { minThreshold: 0.02, startFrames: 3, silenceMs: 500, maxUtteranceMs: 10_000 };

function feed(vad: VoiceActivityDetector, rms: number, from: number, to: number, step = 20) {
  const events: string[] = [];
  for (let t = from; t <= to; t += step) {
    const e = vad.process(rms, t);
    if (e) events.push(`${e}@${t}`);
  }
  return events;
}

describe("VoiceActivityDetector", () => {
  it("stays idle in silence", () => {
    const vad = new VoiceActivityDetector(opts);
    expect(feed(vad, 0.001, 0, 2000)).toEqual([]);
    expect(vad.isSpeaking).toBe(false);
  });

  it("needs several loud frames before reporting speech start (debounce)", () => {
    const vad = new VoiceActivityDetector(opts);
    expect(vad.process(0.2, 0)).toBeNull();
    expect(vad.process(0.2, 20)).toBeNull();
    expect(vad.process(0.2, 40)).toBe("speech-start");
  });

  it("ignores a single click", () => {
    const vad = new VoiceActivityDetector(opts);
    vad.process(0.5, 0);
    vad.process(0.001, 20);
    vad.process(0.5, 40);
    expect(vad.isSpeaking).toBe(false);
  });

  it("reports speech end after the configured silence", () => {
    const vad = new VoiceActivityDetector(opts);
    feed(vad, 0.2, 0, 1000);
    const events = feed(vad, 0.001, 1020, 2000);
    expect(events).toEqual(["speech-end@1500"]);
  });

  it("forces an end after the maximum utterance length", () => {
    const vad = new VoiceActivityDetector({ ...opts, maxUtteranceMs: 1000 });
    const events = feed(vad, 0.2, 0, 2000);
    expect(events[0]).toBe("speech-start@40");
    expect(events[1]).toBe("speech-end@1040");
  });

  it("adapts to background noise", () => {
    const vad = new VoiceActivityDetector(opts);
    feed(vad, 0.03, 0, 5000); // steady fan noise just above minThreshold
    vad.reset();
    // after adaptation the steady noise alone should not count as speech anymore
    const vad2 = new VoiceActivityDetector(opts);
    for (let t = 0; t < 5000; t += 20) vad2.observeNoise(0.03);
    expect(feed(vad2, 0.03, 0, 1000)).toEqual([]);
    expect(feed(vad2, 0.3, 1020, 1200)[0]).toMatch(/^speech-start/);
  });

  it("reports the speech duration", () => {
    const vad = new VoiceActivityDetector(opts);
    feed(vad, 0.2, 0, 800);
    feed(vad, 0.001, 820, 1400);
    expect(vad.lastUtteranceMs).toBeGreaterThanOrEqual(700);
  });
});
