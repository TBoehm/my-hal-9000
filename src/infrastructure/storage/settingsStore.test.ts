import { SettingsStore, type KeyValueStorage } from "./settingsStore";
import { DEFAULT_SETTINGS } from "../../domain/settings";

class MemoryStorage implements KeyValueStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

describe("SettingsStore", () => {
  it("returns defaults when nothing is stored", () => {
    expect(new SettingsStore(new MemoryStorage(), new MemoryStorage()).load()).toEqual(DEFAULT_SETTINGS);
  });

  it("round-trips settings", () => {
    const local = new MemoryStorage();
    const store = new SettingsStore(local, new MemoryStorage());
    store.save({ ...DEFAULT_SETTINGS, anthropicKey: "sk", userName: "Frank" });
    const loaded = new SettingsStore(local, new MemoryStorage()).load();
    expect(loaded.anthropicKey).toBe("sk");
    expect(loaded.userName).toBe("Frank");
  });

  it("keeps secrets only in session storage when persistence is off", () => {
    const local = new MemoryStorage();
    const session = new MemoryStorage();
    const store = new SettingsStore(local, session);
    store.save({ ...DEFAULT_SETTINGS, anthropicKey: "sk", openaiKey: "oa", persistKeys: false });
    expect(JSON.stringify([...local.data.values()])).not.toMatch(/sk|oa"/);
    expect(store.load().anthropicKey).toBe("sk");
    expect(new SettingsStore(local, new MemoryStorage()).load().anthropicKey).toBe("");
  });

  it("survives corrupt JSON", () => {
    const local = new MemoryStorage();
    local.setItem("hal9000.settings", "{nope");
    expect(new SettingsStore(local, new MemoryStorage()).load()).toEqual(DEFAULT_SETTINGS);
  });
});
