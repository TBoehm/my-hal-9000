/**
 * The fan-made HAL 9000 Piper voice ("HAL9000-denoised" by dividebysandwich,
 * trained on the film's dialogue) and the pure helpers to run it.
 */

/** Pinned upstream commit, so the voice cannot change under us. */
const VOICE_REPO =
  "https://raw.githubusercontent.com/dividebysandwich/piper-voice-models/b9c5f3d1d7b6d0e0f5647ae31dbf13b13b0d3a6f";
const PHONEMIZER = "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build";

export const HAL_VOICE = {
  model: `${VOICE_REPO}/HAL9000-denoised/en_US-hal_6409-medium.onnx`,
  config: `${VOICE_REPO}/HAL9000-denoised/en_US-hal_6409-medium.onnx.json`,
  phonemizerWasm: `${PHONEMIZER}/piper_phonemize.wasm`,
  phonemizerData: `${PHONEMIZER}/piper_phonemize.data`,
} as const;

export interface VoiceConfig {
  sampleRate: number;
  espeakVoice: string;
  /** noise_scale, length_scale, noise_w – in the order the model expects. */
  scales: [number, number, number];
  multiSpeaker: boolean;
}

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** Reads the parts of a Piper `.onnx.json` the synthesizer needs. */
export function parseVoiceConfig(json: unknown): VoiceConfig {
  const raw = obj(json);
  const sampleRate = obj(raw.audio).sample_rate;
  const espeakVoice = obj(raw.espeak).voice;
  if (typeof sampleRate !== "number" || typeof espeakVoice !== "string") {
    throw new Error("The HAL voice config could not be read.");
  }
  const inference = obj(raw.inference);
  return {
    sampleRate,
    espeakVoice,
    scales: [num(inference.noise_scale, 0.667), num(inference.length_scale, 1), num(inference.noise_w, 0.8)],
    multiSpeaker: num(raw.num_speakers, 1) > 1,
  };
}

/** espeak-ng voices for the app's speech languages. */
const ESPEAK_VOICES: Record<string, string> = { "en-US": "en-us", "de-DE": "de" };

/**
 * The HAL model was trained on English, but its phoneme set covers other languages:
 * pronouncing the text in the speech language lets HAL speak German with his own voice.
 */
export function espeakVoiceFor(language: string, modelVoice: string): string {
  return ESPEAK_VOICES[language] ?? modelVoice;
}

/** Command line for piper_phonemize (it prints the phoneme ids as JSON). */
export function phonemizeInput(espeakVoice: string, text: string): string[] {
  return ["-l", espeakVoice, "--input", JSON.stringify([{ text: text.trim() }]), "--espeak_data", "/espeak-ng-data"];
}

/** Float PCM (-1..1) → 16-bit mono WAV, which the audio engine can decode. */
export function pcmToWav(pcm: Float32Array, sampleRate: number): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const text = (offset: number, value: string) =>
    [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  pcm.forEach((v, i) => {
    const clipped = Math.max(-1, Math.min(1, v));
    view.setInt16(44 + i * 2, clipped < 0 ? clipped * 32768 : Math.min(32767, clipped * 32768), true);
  });
  return view.buffer;
}

/** Status line while the voice downloads (total 0 = unknown size). */
export function downloadStatus(loaded: number, total: number): string {
  const mb = (bytes: number) => Math.round(bytes / 1_000_000);
  return total > 0
    ? `Downloading HAL's voice … ${Math.round((loaded / total) * 100)} % of ${mb(total)} MB`
    : `Downloading HAL's voice … ${mb(loaded)} MB`;
}
