import type { PreviewStatus } from "../application/voicePreview";
import { formatRemaining } from "../domain/speechDuration";

/** Text and progress (0–1, or null for none) shown next to the "Test voice" button. */
export function voicePreviewLabel(status: PreviewStatus): { text: string; progress: number | null } {
  switch (status.phase) {
    case "idle":
      return { text: "", progress: null };
    case "preparing":
      return { text: "Preparing…", progress: null };
    case "playing":
      if (status.total === null || status.remaining === null || status.total <= 0)
        return { text: "Playing…", progress: null };
      return {
        text: `${status.estimated ? "≈ " : ""}${formatRemaining(status.remaining)} left`,
        progress: Math.min(1, Math.max(0, 1 - status.remaining / status.total)),
      };
  }
}
