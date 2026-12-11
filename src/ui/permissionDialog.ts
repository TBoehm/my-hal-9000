import type { PermissionPrompt } from "../domain/mediaAccess";

export type PermissionChoice = "mic+camera" | "mic" | "retry" | "cancel";
const CHOICES: readonly PermissionChoice[] = ["mic+camera", "mic", "retry", "cancel"];

/** First-run explanation of microphone/camera access, shown before the browser's own prompt. */
export class PermissionDialog {
  constructor(private readonly dialog: HTMLDialogElement) {}

  ask(variant: Exclude<PermissionPrompt, "none">): Promise<PermissionChoice> {
    this.dialog.querySelectorAll<HTMLElement>("[data-variant]").forEach((el) => {
      el.hidden = el.dataset.variant !== variant;
    });
    this.dialog.returnValue = "";
    this.dialog.showModal();
    return new Promise((resolve) => {
      this.dialog.addEventListener(
        "close",
        () => {
          const value = this.dialog.returnValue as PermissionChoice;
          resolve(CHOICES.includes(value) ? value : "cancel");
        },
        { once: true },
      );
    });
  }
}
