export type HalVoiceChoice = "accept" | "browser" | "dismissed";

/** Private-use notice shown once before HAL's fan-made voice downloads. */
export class HalVoiceNotice {
  constructor(private readonly dialog: HTMLDialogElement) {}

  ask(): Promise<HalVoiceChoice> {
    this.dialog.returnValue = "";
    if (!this.dialog.open) this.dialog.showModal();
    return new Promise((resolve) => {
      this.dialog.addEventListener(
        "close",
        () => {
          const value = this.dialog.returnValue;
          resolve(value === "accept" || value === "browser" ? value : "dismissed");
        },
        { once: true },
      );
    });
  }
}
