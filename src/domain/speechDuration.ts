/** Typical speaking speed at rate 1, in characters per second (incl. spaces and punctuation). */
const CHARS_PER_SECOND = 14;

/**
 * Rough length of a spoken text, for voices that do not report their duration
 * (e.g. the browser's built-in speech synthesis).
 */
export function estimateSpeechSeconds(text: string, rate: number): number {
  return text.trim().length / (CHARS_PER_SECOND * Math.max(rate, 0.1));
}

/** Formats a countdown as m:ss, rounded up so it reaches 0:00 only at the end. */
export function formatRemaining(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds - 1e-6));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
