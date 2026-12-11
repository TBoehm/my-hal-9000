import type { Capabilities } from "../../domain/setupCheck";
import { webSpeechAvailable } from "../stt/webSpeechRecognizer";

/** Detects the browser features HAL's ears and voice rely on. */
export function detectCapabilities(): Capabilities {
  return {
    speechRecognition: webSpeechAvailable(),
    speechSynthesis: "speechSynthesis" in window,
    microphone: window.isSecureContext && typeof navigator.mediaDevices?.getUserMedia === "function",
  };
}
