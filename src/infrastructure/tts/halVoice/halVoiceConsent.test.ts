import { halVoiceConsent } from "./halVoiceConsent";

function memoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe("halVoiceConsent", () => {
  it("is not given until the user accepts the notice", () => {
    const storage = memoryStorage();
    expect(halVoiceConsent.given(storage)).toBe(false);
    halVoiceConsent.give(storage);
    expect(halVoiceConsent.given(storage)).toBe(true);
  });
});
