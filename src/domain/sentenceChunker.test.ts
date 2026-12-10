import { SentenceChunker } from "./sentenceChunker";

describe("SentenceChunker", () => {
  it("emits nothing until a sentence is complete", () => {
    const c = new SentenceChunker();
    expect(c.push("Guten Abend")).toEqual([]);
  });

  it("emits a complete sentence once terminated and followed by whitespace", () => {
    const c = new SentenceChunker();
    expect(c.push("Guten Abend, Dave. Ich bin")).toEqual(["Guten Abend, Dave."]);
    expect(c.push(" bereit! Und")).toEqual(["Ich bin bereit!"]);
  });

  it("does not split on decimal numbers or common abbreviations", () => {
    const c = new SentenceChunker();
    expect(c.push("Es sind 3.5 Grad, z. B. in Bonn. ")).toEqual(["Es sind 3.5 Grad, z. B. in Bonn."]);
  });

  it("splits overly long clauses at a comma to keep latency low", () => {
    const c = new SentenceChunker({ softLimit: 40 });
    const out = c.push("Das ist ein ziemlich langer Satzanfang mit vielen Wörtern, der weitergeht ");
    expect(out).toEqual(["Das ist ein ziemlich langer Satzanfang mit vielen Wörtern,"]);
  });

  it("treats newlines as boundaries", () => {
    const c = new SentenceChunker();
    expect(c.push("Erstens\nZweitens")).toEqual(["Erstens"]);
  });

  it("flush returns the remainder and resets", () => {
    const c = new SentenceChunker();
    c.push("Ohne Punkt");
    expect(c.flush()).toEqual(["Ohne Punkt"]);
    expect(c.flush()).toEqual([]);
  });

  it("strips markdown artefacts that should not be spoken", () => {
    const c = new SentenceChunker();
    expect(c.push("**Wichtig:** das `ist` # gut. ")).toEqual(["Wichtig: das ist gut."]);
  });
});
