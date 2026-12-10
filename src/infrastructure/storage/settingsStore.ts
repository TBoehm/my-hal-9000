import { DEFAULT_SETTINGS, normalizeSettings, SECRET_KEYS, type Settings } from "../../domain/settings";

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY = "hal9000.settings";
const SECRETS_KEY = "hal9000.secrets";

/** Persists settings; secrets go to session storage unless the user opts in. */
export class SettingsStore {
  constructor(
    private readonly local: KeyValueStorage,
    private readonly session: KeyValueStorage,
  ) {}

  load(): Settings {
    const stored = readJson(this.local, KEY);
    const secrets = readJson(this.session, SECRETS_KEY);
    if (!stored && !secrets) return { ...DEFAULT_SETTINGS, mcpServers: [] };
    return normalizeSettings({ ...(stored ?? {}), ...(secrets ?? {}) });
  }

  save(settings: Settings): void {
    if (settings.persistKeys) {
      this.session.removeItem(SECRETS_KEY);
      this.local.setItem(KEY, JSON.stringify(settings));
      return;
    }
    const secretKeys = new Set<string>(SECRET_KEYS);
    const entries = Object.entries(settings);
    const persistent = Object.fromEntries(entries.filter(([k]) => !secretKeys.has(k)));
    const secrets = Object.fromEntries(entries.filter(([k]) => secretKeys.has(k)));
    this.session.setItem(SECRETS_KEY, JSON.stringify(secrets));
    this.local.setItem(KEY, JSON.stringify(persistent));
  }
}

function readJson(storage: KeyValueStorage, key: string): Record<string, unknown> | null {
  try {
    const raw = storage.getItem(key);
    const value: unknown = raw ? JSON.parse(raw) : null;
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
