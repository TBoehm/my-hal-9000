import { estimateSpeechSeconds, formatRemaining } from "./speechDuration";

describe("estimateSpeechSeconds", () => {
  it("grows with the length of the text", () => {
    const short = estimateSpeechSeconds("Hello.", 1);
    const long = estimateSpeechSeconds("Good evening. I am a HAL 9000 computer. I am completely operational.", 1);
    expect(long).toBeGreaterThan(short);
    expect(long).toBeGreaterThan(3);
    expect(long).toBeLessThan(8);
  });

  it("takes longer at a slower speaking rate", () => {
    const text = "I am completely operational.";
    expect(estimateSpeechSeconds(text, 0.5)).toBeCloseTo(estimateSpeechSeconds(text, 1) * 2);
  });
});

describe("formatRemaining", () => {
  it("rounds up to whole seconds", () => {
    expect(formatRemaining(4.2)).toBe("0:05");
    expect(formatRemaining(65)).toBe("1:05");
  });

  it("never shows negative time", () => {
    expect(formatRemaining(-3)).toBe("0:00");
  });
});
