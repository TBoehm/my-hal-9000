import { requireElement } from "./dom";
import { normalizeSettings, type McpServer, type Settings } from "../domain/settings";
import { isVisible } from "./settingsLayout";
import type { PreviewStatus } from "../application/voicePreview";
import { voicePreviewLabel } from "./voicePreviewLabel";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Two-way binding between the settings <dialog> and a Settings object. */
export class SettingsDialog {
  private readonly form: HTMLFormElement;
  private readonly mcpList: HTMLElement;
  private openRouterModelsLoaded = false;
  /** The settings the dialog was opened with; keeps values that have no form field. */
  private base: Settings | null = null;

  constructor(
    private readonly dialog: HTMLDialogElement,
    private readonly hooks: {
      onSave(settings: Settings): void;
      /** Called after the dialog closed (saved or cancelled). */
      onClose?(): void;
      /** Plays a voice sample; a new call replaces the sample that is playing. */
      onTestVoice(settings: Settings): void;
      /** Stops the voice sample, e.g. when the dialog closes. */
      onStopVoiceTest(): void;
      browserVoices(language: string): { name: string; lang: string }[];
      /** Lists the models available on OpenRouter. */
      openRouterModels(): Promise<{ id: string; name: string }[]>;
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
      this.updateVisibility();
    });
    dialog.addEventListener("close", () => {
      this.hooks.onStopVoiceTest();
      if (dialog.returnValue === "save") this.hooks.onSave(this.read());
      this.hooks.onClose?.();
    });
  }

  open(settings: Settings, hint = ""): void {
    this.base = settings;
    this.write(settings);
    requireElement("#settings-hint", this.dialog).textContent = hint;
    this.dialog.returnValue = "";
    this.dialog.showModal();
  }

  /** Shows the countdown of the voice sample next to the "Test voice" button. */
  showVoicePreview(status: PreviewStatus): void {
    const { text, progress } = voicePreviewLabel(status);
    const bar = requireElement<HTMLProgressElement>("#voice-test-progress", this.dialog);
    requireElement("#voice-test-time", this.dialog).textContent = text;
    bar.hidden = status.phase === "idle";
    if (progress === null) bar.removeAttribute("value");
    else bar.value = progress;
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
    if (values.llmProvider === "openrouter") void this.loadOpenRouterModels();
  }

  /** Keeps fields bound to the same setting (e.g. a shared API key) in sync. */
  private mirror(target: EventTarget | null): void {
    if (!(target instanceof HTMLInputElement) || !target.dataset.setting || target.type === "checkbox") return;
    for (const field of this.fields()) {
      if (field !== target && field.dataset.setting === target.dataset.setting) field.value = target.value;
    }
  }

  private async loadOpenRouterModels(): Promise<void> {
    if (this.openRouterModelsLoaded) return;
    this.openRouterModelsLoaded = true;
    const list = requireElement<HTMLDataListElement>("#openrouter-models", this.form);
    const status = requireElement("#openrouter-models-status", this.form);
    try {
      const models = await this.hooks.openRouterModels();
      list.replaceChildren(...models.map((m) => new Option(m.name, m.id)));
      status.textContent = `${models.length} models available – start typing to search. Default: anthropic/claude-sonnet-5.5.`;
    } catch {
      this.openRouterModelsLoaded = false;
      status.textContent = "Could not load the model list. You can still type any OpenRouter model slug.";
    }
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
    return normalizeSettings({ ...this.base, ...raw });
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
