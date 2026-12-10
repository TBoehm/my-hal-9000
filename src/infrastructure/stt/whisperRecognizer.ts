import type { Settings } from "../../domain/settings";
import { VoiceActivityDetector } from "../../domain/voiceActivityDetector";
import type { SpeechRecognizer } from "../../application/ports";
import type { AudioEngine } from "../audio/audioEngine";
import { sensitivityToThreshold } from "../audio/levels";
import { transcribe, transcriptionTarget } from "./transcriptionClient";

const TICK_MS = 20;
const IDLE_RECYCLE_MS = 15_000;
const MIN_SPEECH_MS = 250;

/**
 * Records with MediaRecorder, cuts the utterance with local VAD (no audio
 * leaves the browser before you actually speak) and transcribes it with
 * an OpenAI-compatible Whisper endpoint (OpenAI or Groq).
 */
export class WhisperRecognizer implements SpeechRecognizer {
  constructor(
    private readonly audio: AudioEngine,
    private readonly settings: () => Settings,
  ) {}

  async listen(signal: AbortSignal, onInterim?: (text: string) => void): Promise<string | null> {
    const settings = this.settings();
    const target = transcriptionTarget(settings);
    if (!target) throw new Error("Kein Whisper-Anbieter konfiguriert.");
    const stream = await this.audio.microphone();

    for (;;) {
      if (signal.aborted) return null;
      const blob = await this.recordUtterance(stream, settings, signal);
      if (!blob || signal.aborted) return null;
      onInterim?.("…");
      const text = await transcribe(target, blob, signal);
      if (text.trim()) return text;
    }
  }

  private recordUtterance(stream: MediaStream, s: Settings, signal: AbortSignal): Promise<Blob | null> {
    return new Promise((resolve) => {
      const vad = new VoiceActivityDetector({
        minThreshold: sensitivityToThreshold(s.micSensitivity),
        startFrames: 3,
        silenceMs: s.silenceMs,
        maxUtteranceMs: 30_000,
      });
      const mimeType = pickMimeType();
      let recorder = this.newRecorder(stream, mimeType);
      let chunks: Blob[] = [];
      let startedAt = performance.now();
      let finished = false;

      const attach = (r: MediaRecorder) => {
        r.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      };
      attach(recorder);
      recorder.start();

      const cleanup = () => {
        clearInterval(timer);
        signal.removeEventListener("abort", onAbort);
      };
      const finish = (keep: boolean) => {
        if (finished) return;
        finished = true;
        cleanup();
        recorder.onstop = () =>
          resolve(keep ? new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }) : null);
        if (recorder.state !== "inactive") recorder.stop();
        else resolve(null);
      };
      const onAbort = () => finish(false);
      signal.addEventListener("abort", onAbort, { once: true });

      const timer = setInterval(() => {
        const now = performance.now();
        const event = vad.process(this.audio.micLevel(), now);
        if (event === "speech-end") {
          if (vad.lastUtteranceMs >= MIN_SPEECH_MS) finish(true);
          else recycle();
        } else if (!vad.isSpeaking && now - startedAt > IDLE_RECYCLE_MS) {
          recycle(); // keep idle recordings small
        }
      }, TICK_MS);

      const recycle = () => {
        const old = recorder;
        old.ondataavailable = null;
        if (old.state !== "inactive") old.stop();
        chunks = [];
        recorder = this.newRecorder(stream, mimeType);
        attach(recorder);
        recorder.start();
        startedAt = performance.now();
      };
    });
  }

  private newRecorder(stream: MediaStream, mimeType: string | undefined): MediaRecorder {
    return new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  }
}

function pickMimeType(): string | undefined {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t));
}
