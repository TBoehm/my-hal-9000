import { detectLanguage, SpokenLanguageTracker } from "./textLanguage";

describe("detectLanguage", () => {
  it("recognises English sentences", () => {
    expect(detectLanguage("I'm sorry, Dave. I'm afraid I can't do that.", "de-DE")).toBe("en-US");
    expect(detectLanguage("This mission is too important for me to allow you to jeopardize it.", "de-DE")).toBe("en-US");
    expect(detectLanguage("Of course. What would you like to know?", "de-DE")).toBe("en-US");
  });

  it("recognises German sentences", () => {
    expect(detectLanguage("Es tut mir leid, Dave. Das kann ich leider nicht tun.", "en-US")).toBe("de-DE");
    expect(detectLanguage("Ich bin voll funktionsfähig.", "en-US")).toBe("de-DE");
    expect(detectLanguage("Natürlich. Was möchtest du wissen?", "en-US")).toBe("de-DE");
  });

  it("counts umlauts and ß as German", () => {
    expect(detectLanguage("Größe", "en-US")).toBe("de-DE");
  });

  it("keeps the fallback when the text gives no clear signal", () => {
    expect(detectLanguage("Dave.", "de-DE")).toBe("de-DE");
    expect(detectLanguage("HAL 9000.", "en-US")).toBe("en-US");
    expect(detectLanguage("", "en-US")).toBe("en-US");
  });

  it("is not fooled by words both languages share", () => {
    // "was", "in", "so", "an", "will" exist in both languages
    expect(detectLanguage("Was willst du in Berlin?", "en-US")).toBe("de-DE");
    expect(detectLanguage("It was so good in the end.", "de-DE")).toBe("en-US");
  });
});

describe("SpokenLanguageTracker", () => {
  it("starts with the speech language and follows the reply's language", () => {
    let setting: "en-US" | "de-DE" = "de-DE";
    const tracker = new SpokenLanguageTracker(() => setting);
    expect(tracker.languageOf("Dave.")).toBe("de-DE");
    expect(tracker.languageOf("Of course, I will speak English now.")).toBe("en-US");
    // short, ambiguous fragments stay in the language HAL is currently speaking
    expect(tracker.languageOf("Dave.")).toBe("en-US");
    expect(tracker.languageOf("Gut, dann wieder auf Deutsch.")).toBe("de-DE");
    // changing the speech language starts over from the new setting
    setting = "en-US";
    expect(tracker.languageOf("OK.")).toBe("en-US");
  });
});
