/** Microphone and camera access: states, first-run permission prompt, error handling (pure). */
export type DeviceKind = "mic" | "camera";
export type DeviceState = "off" | "starting" | "on" | "blocked";
export type PermissionStatus = "granted" | "denied" | "prompt" | "unknown";
export type PermissionPrompt = "none" | "ask" | "blocked";
export type MediaFailure = "blocked" | "missing" | "busy" | "other";

const NAME: Record<DeviceKind, string> = { mic: "Mic", camera: "Camera" };
const LONG_NAME: Record<DeviceKind, string> = { mic: "microphone", camera: "camera" };

export function deviceLabel(kind: DeviceKind, state: DeviceState): string {
  return state === "starting" ? `${NAME[kind]} …` : `${NAME[kind]} ${state}`;
}

/**
 * Whether to explain mic/camera access before the browser asks:
 * once on the first start, and every time the microphone is blocked.
 */
export function permissionPrompt(input: { onboarded: boolean; mic: PermissionStatus }): PermissionPrompt {
  if (input.mic === "denied") return "blocked";
  if (input.mic === "granted" || input.onboarded) return "none";
  return "ask";
}

/** Maps a getUserMedia rejection to what the person can do about it. */
export function classifyMediaError(error: unknown): MediaFailure {
  const name = typeof error === "object" && error !== null && "name" in error ? String(error.name) : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "blocked";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "other";
}

export function mediaErrorMessage(kind: DeviceKind, failure: MediaFailure): string {
  const device = LONG_NAME[kind];
  switch (failure) {
    case "blocked":
      return `The ${device} is blocked. Allow it via the icon in the address bar, then try again.`;
    case "missing":
      return `No ${device} found. Connect one and try again.`;
    case "busy":
      return `The ${device} is in use by another app. Close it and try again.`;
    default:
      return `The ${device} could not be started.`;
  }
}
