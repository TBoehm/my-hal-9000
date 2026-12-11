import { deviceLabel, type DeviceKind, type DeviceState } from "../domain/mediaAccess";

/** Keeps the mic/camera buttons and the "live" recording badge in sync with the devices. */
export class MediaControls {
  private readonly states: Record<DeviceKind, DeviceState> = { mic: "off", camera: "off" };

  constructor(private readonly el: { mic: HTMLElement; camera: HTMLElement; live: HTMLElement }) {
    this.render("mic");
    this.render("camera");
  }

  state(kind: DeviceKind): DeviceState {
    return this.states[kind];
  }

  set(kind: DeviceKind, state: DeviceState): void {
    this.states[kind] = state;
    this.render(kind);
  }

  private render(kind: DeviceKind): void {
    const state = this.states[kind];
    const button = this.el[kind];
    button.dataset.device = state;
    button.setAttribute("aria-pressed", String(state === "on"));
    const label = button.querySelector(".label");
    if (label) label.textContent = deviceLabel(kind, state);

    const badge = this.el.live.querySelector<HTMLElement>(`[data-live="${kind}"]`);
    if (badge) badge.hidden = state !== "on";
    this.el.live.hidden = this.states.mic !== "on" && this.states.camera !== "on";
  }
}
