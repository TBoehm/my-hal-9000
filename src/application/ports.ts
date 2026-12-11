/**
 * Ports (interfaces) the application layer depends on. Infrastructure
 * adapters implement them; tests use fakes.
 */
import type { ContentBlock, Message } from "../domain/conversation";

export interface ModelRequest {
  system: string;
  messages: readonly Message[];
  /** Called for every streamed text delta. */
  onText: (delta: string) => void;
}

export interface ModelReply {
  /** Full assistant content (incl. tool blocks) to keep in the history. */
  content: ContentBlock[];
  /** Concatenated visible text. */
  text: string;
  stopReason: string | null;
}

export interface LanguageModel {
  reply(request: ModelRequest, signal: AbortSignal): Promise<ModelReply>;
}

export interface SpeechRecognizer {
  /** Resolves with one utterance, or null if nothing usable was heard. */
  listen(signal: AbortSignal, onInterim?: (text: string) => void): Promise<string | null>;
}

export interface PreparedSpeech {
  /** Playback length in seconds, if known. */
  durationSeconds?: number;
  /** True when durationSeconds is only a guess (e.g. browser voices). */
  durationIsEstimate?: boolean;
  /** Plays the audio; resolves when finished or aborted. */
  play(signal: AbortSignal): Promise<void>;
}

export interface SpeechSynthesizer {
  /** Synthesizes ahead of time so playback can start without delay. */
  prepare(text: string, signal: AbortSignal): Promise<PreparedSpeech>;
}

export interface CameraObservation {
  description: string | null;
  snapshot: { mediaType: "image/jpeg"; data: string } | null;
}

export interface Observer {
  observe(): CameraObservation;
}
