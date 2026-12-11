import type { HalState } from "./halController";

export type EyeAction = "power-on" | "power-off" | "interrupt";

/** What a tap on the eye (or the space bar) does: a toggle that first stops HAL mid-answer. */
export function eyeAction(state: HalState): EyeAction {
  if (state === "off") return "power-on";
  if (state === "listening") return "power-off";
  return "interrupt";
}

const LABEL: Record<EyeAction, string> = {
  "power-on": "Switch HAL on",
  "power-off": "Switch HAL off",
  interrupt: "Interrupt HAL",
};

export function eyeLabel(state: HalState): string {
  return LABEL[eyeAction(state)];
}
