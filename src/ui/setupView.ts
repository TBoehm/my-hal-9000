import { requireElement } from "./dom";
import type { SetupItem, SetupItemId } from "../domain/setupCheck";

/** Live result of the speech check for one item. */
export type CheckState = "testing" | "passed" | "failed";

/** The first-run system check dialog: brain, voice and ears with their status. */
export class SetupView {
  private readonly testButton: HTMLButtonElement;

  constructor(
    private readonly dialog: HTMLDialogElement,
    hooks: { onOpenSettings(): void; onRunCheck(): void; onClose?(): void },
  ) {
    this.testButton = requireElement<HTMLButtonElement>("#btn-setup-test", dialog);
    this.testButton.addEventListener("click", () => {
      if (this.testButton.dataset.done === "true") this.dialog.close("done");
      else hooks.onRunCheck();
    });
    requireElement("#btn-setup-settings", dialog).addEventListener("click", () => hooks.onOpenSettings());
    dialog.addEventListener("close", () => hooks.onClose?.());
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  open(items: SetupItem[], advice: string | null): void {
    this.render(items, advice);
    if (!this.dialog.open) this.dialog.showModal();
  }

  /** Shows the static status of each item (after opening or changing settings). */
  render(items: SetupItem[], advice: string | null): void {
    for (const item of items) {
      const row = this.row(item.id);
      row.dataset.status = item.status;
      this.detail(item.id).textContent = item.detail;
      const hint = row.querySelector<HTMLElement>("[data-openrouter-hint]");
      if (hint) hint.hidden = !item.suggestOpenRouter;
    }
    const browser = requireElement("#setup-browser", this.dialog);
    browser.textContent = advice ?? "";
    browser.hidden = !advice;
    const speechReady = items.filter((i) => i.id !== "brain").some((i) => i.status === "ready");
    this.testButton.disabled = !speechReady;
    this.setDone(false);
  }

  mark(id: SetupItemId, state: CheckState, detail: string): void {
    this.row(id).dataset.status = state;
    this.detail(id).textContent = detail;
  }

  busy(on: boolean): void {
    this.testButton.disabled = on;
    this.testButton.textContent = on ? "Checking …" : "Start speech check";
  }

  /** After a successful check the main button closes the dialog. */
  setDone(done: boolean): void {
    this.testButton.dataset.done = String(done);
    if (done) this.testButton.textContent = "Done";
  }

  private row(id: SetupItemId): HTMLElement {
    return requireElement(`[data-item="${id}"]`, this.dialog);
  }

  private detail(id: SetupItemId): HTMLElement {
    return requireElement(".checklist__detail", this.row(id));
  }
}
