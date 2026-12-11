import { requireElement } from "./dom";
import { normalizeSettings, type McpServer, type Settings } from "../domain/settings";
import { isVisible } from "./settingsLayout";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type ModelOption = { id: string; name: string };
type SpeechModelOption = ModelOption & { voices: string[] };

/** Two-way binding between the settings <dialog> and a Settings object. */
export class SettingsDialog {
  private readonly form: HTMLFormElement;
  private readonly mcpList: HTMLElement;
  private readonly loaded = new Set<string>();
  private speechModels: SpeechModelOption[] | null = null;

  constructor(
    private readonly dialog: HTMLDialogElement,
    private readonly hooks: {
      onSave(settings: Settings): void;
      onTestVoice(settings: Settings): void;
      browserVoices(language: string): { name: string; lang: string }[];
      /** Lists the models available on OpenRouter. */
      openRouterModels(): Promise<ModelOption[]>;
      /** Lists OpenRouter's speech-to-text models. */
      openRouterTranscriptionModels(): Promise<ModelOption[]>;
      /** Lists OpenRouter's text-to-speech models with their voices. */
      openRouterSpeechModels(): Promise<SpeechModelOption[]>;
    },
  ) {
    this.form = requireElement<HTMLFormElement>("form", dialog);
    this.mcpList = requireElement("#mcp-list", dialog);

    requireElement("#btn-add-mcp", dialog).addEventListener("click", () =>
      this.addMcpRow({ name: "", url: "", token: "", enabled: true }),
    );
    requireElement("#btn-test-voice", dialog).addEventListener("click", () => this.hooks.onTestVoice(this.read()));
    this.form.addEventListener("input", (e) => {
      this.syncOutputs(e.target);
      this.mirror(e.target);
      if (e.target instanceof HTMLInputElement && e.target.dataset.setting === "openrouterTtsModel") this.fillVoices();
      this.updateVisibility();
    });
    dialog.addEventListener("close", () => {
      if (dialog.returnValue === "save") this.hooks.onSave(this.read());
    });
  }

  open(settings: Settings, hint = ""): void {
    this.write(settings);
    requireElement("#settings-hint", this.dialog).textContent = hint;
    this.dialog.returnValue = "";
    this.dialog.showModal();
  }

  private fields(): Field[] {
    return [...this.form.querySelectorAll<Field>("[data-setting]")];
  }

  private write(settings: Settings): void {
    this.fillBrowserVoices(settings);
    for (const field of this.fields()) {
      const value = settings[field.dataset.setting as keyof Settings];
      if (field instanceof HTMLInputElement && field.type === "checkbox") field.checked = Boolean(value);
      else field.value = String(value ?? "");
      this.syncOutputs(field);
    }
    this.mcpList.replaceChildren();
    settings.mcpServers.forEach((s) => this.addMcpRow(s));
    this.updateVisibility();
  }

  /** Shows only the fields that belong to the selected providers. */
  private updateVisibility(): void {
    const values: Record<string, string> = {};
    for (const select of this.form.querySelectorAll<HTMLSelectElement>("select[data-setting]")) {
      values[select.dataset.setting ?? ""] = select.value;
    }
    for (const el of this.form.querySelectorAll<HTMLElement>("[data-show]")) {
      el.hidden = !isVisible(el.dataset.show ?? "", values);
    }
    if (values.llmProvider === "openrouter") {
      void this.loadList("chat", this.hooks.openRouterModels, "#openrouter-models", "#openrouter-models-status", (n) =>
        `${n} models available – start typing to search. Default: anthropic/claude-sonnet-5.5.`,
      );
    }
    if (values.sttProvider === "openrouter") {
      void this.loadList(
        "stt",
        this.hooks.openRouterTranscriptionModels,
        "#openrouter-stt-models",
        "#openrouter-stt-status",
        (n) => `${n} transcription models available – start typing to search.`,
      );
    }
    if (values.ttsProvider === "openrouter") void this.loadSpeechModels();
  }

  /** Keeps fields bound to the same setting (e.g. a shared API key) in sync. */
  private mirror(target: EventTarget | null): void {
    const editable = target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type !== "checkbox");
    if (!editable || !target.dataset.setting) return;
    for (const field of this.fields()) {
      if (field !== target && field.dataset.setting === target.dataset.setting) field.value = target.value;
    }
  }

  /** Fills a <datalist> once from a model catalog; failures can be retried. */
  private async loadList(
    key: string,
    load: () => Promise<ModelOption[]>,
    listId: string,
    statusId: string,
    describe: (count: number) => string,
  ): Promise<void> {
    if (this.loaded.has(key)) return;
    this.loaded.add(key);
    const list = requireElement<HTMLDataListElement>(listId, this.form);
    const status = requireElement(statusId, this.form);
    try {
      const models = await load();
      list.replaceChildren(...models.map((m) => new Option(m.name, m.id)));
      status.textContent = describe(models.length);
    } catch {
      this.loaded.delete(key);
      status.textContent = "Could not load the model list. You can still type any OpenRouter model slug.";
    }
  }

  private async loadSpeechModels(): Promise<void> {
    if (!this.speechModels) {
      await this.loadList(
        "speech",
        async () => (this.speechModels = await this.hooks.openRouterSpeechModels()),
        "#openrouter-tts-models",
        "#openrouter-tts-status",
        (n) => `${n} voice models available – start typing to search.`,
      );
    }
    this.fillVoices();
  }

  /** Offers the voices of the selected OpenRouter speech model. */
  private fillVoices(): void {
    const model = requireElement<HTMLInputElement>('[data-setting="openrouterTtsModel"]', this.form).value;
    const voices = this.speechModels?.find((m) => m.id === model)?.voices ?? [];
    requireElement<HTMLDataListElement>("#openrouter-voices", this.form).replaceChildren(
      ...voices.map((v) => new Option(v, v)),
    );
  }

  private read(): Settings {
    const raw: Record<string, unknown> = {};
    for (const field of this.fields()) {
      const key = field.dataset.setting;
      if (!key) continue;
      if (field instanceof HTMLInputElement && field.type === "checkbox") raw[key] = field.checked;
      else if (field instanceof HTMLInputElement && (field.type === "range" || field.type === "number"))
        raw[key] = Number(field.value);
      else raw[key] = field.value;
    }
    raw.mcpServers = [...this.mcpList.querySelectorAll<HTMLElement>(".mcp-row")].map((row) => {
      const get = (k: string) => requireElement<HTMLInputElement>(`[data-mcp="${k}"]`, row);
      return { enabled: get("enabled").checked, name: get("name").value, url: get("url").value, token: get("token").value };
    });
    return normalizeSettings(raw);
  }

  private addMcpRow(server: McpServer): void {
    const row = document.createElement("div");
    row.className = "mcp-row";
    const input = (key: string, value: string, placeholder: string, type = "text") => {
      const el = document.createElement("input");
      el.type = type;
      el.dataset.mcp = key;
      el.placeholder = placeholder;
      el.value = value;
      el.setAttribute("aria-label", placeholder);
      if (type === "password") el.autocomplete = "off";
      return el;
    };
    const enabled = document.createElement("input");
    enabled.type = "checkbox";
    enabled.dataset.mcp = "enabled";
    enabled.checked = server.enabled;
    enabled.title = "enabled";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary";
    remove.textContent = "✕";
    remove.title = "Remove";
    remove.addEventListener("click", () => row.remove());
    row.append(
      enabled,
      input("name", server.name, "Name"),
      input("url", server.url, "https://…/mcp", "url"),
      input("token", server.token, "Token (optional)", "password"),
      remove,
    );
    this.mcpList.append(row);
  }

  private fillBrowserVoices(settings: Settings): void {
    const select = requireElement<HTMLSelectElement>("#browser-voices", this.form);
    const voices = this.hooks.browserVoices(settings.language);
    select.replaceChildren(new Option("automatic", ""), ...voices.map((v) => new Option(`${v.name} (${v.lang})`, v.name)));
  }

  private syncOutputs(target: EventTarget | null): void {
    if (!(target instanceof HTMLInputElement) || target.type !== "range") return;
    const out = this.form.querySelector<HTMLOutputElement>(`output[data-for="${target.dataset.setting}"]`);
    if (out) out.value = target.value;
  }
}
