const CONSENT_KEY = "hal9000.halVoiceConsent";

type Storage2 = Pick<Storage, "getItem" | "setItem">;

/**
 * Whether the user accepted the private-use notice for HAL's fan-made voice.
 * Kept apart from the settings so unsaved drafts (e.g. "Test voice") cannot lose it.
 */
export const halVoiceConsent = {
  given: (storage: Storage2 = localStorage) => storage.getItem(CONSENT_KEY) === "1",
  give: (storage: Storage2 = localStorage) => storage.setItem(CONSENT_KEY, "1"),
};
