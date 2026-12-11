import { voicePreviewLabel } from "./voicePreviewLabel";

describe("voicePreviewLabel", () => {
  it("is empty when nothing plays", () => {
    expect(voicePreviewLabel({ phase: "idle" })).toEqual({ text: "", progress: null });
  });

  it("says that the sample is being prepared", () => {
    expect(voicePreviewLabel({ phase: "preparing" })).toEqual({ text: "Preparing…", progress: null });
  });

  it("shows the remaining time and how far playback is", () => {
    expect(voicePreviewLabel({ phase: "playing", total: 6, remaining: 4.5, estimated: false })).toEqual({
      text: "0:05 left",
      progress: 0.25,
    });
  });

  it("marks estimated times", () => {
    expect(voicePreviewLabel({ phase: "playing", total: 4, remaining: 2, estimated: true }).text).toBe("≈ 0:02 left");
  });

  it("falls back to a plain playing label without a known length", () => {
    expect(voicePreviewLabel({ phase: "playing", total: null, remaining: null, estimated: false })).toEqual({
      text: "Playing…",
      progress: null,
    });
  });
});
