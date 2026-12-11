import type { PermissionStatus } from "../domain/mediaAccess";

const ONBOARDED_KEY = "hal9000.mediaOnboarded";

/** Reads the browser's permission state without prompting (Safari/Firefox may not support it). */
export async function queryPermission(name: "microphone" | "camera"): Promise<PermissionStatus> {
  try {
    const status = await navigator.permissions.query({ name: name as PermissionName });
    return status.state;
  } catch {
    return "unknown";
  }
}

/** Triggers one combined browser prompt for the chosen devices, then releases them again. */
export async function requestAccess(devices: { audio: boolean; video: boolean }): Promise<void> {
  const stream = await navigator.mediaDevices.getUserMedia(devices);
  stream.getTracks().forEach((t) => t.stop());
}

export const onboarding = {
  done: (storage: Storage = localStorage) => storage.getItem(ONBOARDED_KEY) === "1",
  complete: (storage: Storage = localStorage) => storage.setItem(ONBOARDED_KEY, "1"),
};
