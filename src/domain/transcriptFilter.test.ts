import { cleanTranscript } from "./transcriptFilter";

describe("cleanTranscript", () => {
  it("trims whitespace", () => {
    expect(cleanTranscript("  Hallo HAL  ")).toBe("Hallo HAL");
  });

  it.each([
    "Untertitel der Amara.org-Community",
    "Untertitelung des ZDF, 2020",
    "Vielen Dank.",
    "Thanks for watching!",
    "...",
    "",
    "Musik",
    "you",
    "Bye.",
    "Thank you.",
  ])("drops known Whisper hallucination %j", (text) => {
    expect(cleanTranscript(text)).toBeNull();
  });

  it("keeps real sentences that merely contain thanks", () => {
    expect(cleanTranscript("Vielen Dank, und wie wird das Wetter morgen?")).toBe(
      "Vielen Dank, und wie wird das Wetter morgen?",
    );
  });
});
