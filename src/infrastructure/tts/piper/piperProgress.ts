/** Download progress as reported by piper-tts-web. */
export interface PiperProgress {
  url: string;
  loaded: number;
  total: number;
}

/** Piper reports chunked synthesis through the same callback under this URL. */
const INFERENCE_PROGRESS_URL = "tts://inference-progress";

/** A short status line for the voice download, or null for events not worth showing. */
export function downloadStatus(progress: PiperProgress): string | null {
  if (progress.url === INFERENCE_PROGRESS_URL || !(progress.total > 0)) return null;
  return `Downloading HAL's voice … ${Math.round((progress.loaded / progress.total) * 100)} %`;
}
