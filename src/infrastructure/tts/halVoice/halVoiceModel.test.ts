import { downloadStatus, espeakVoiceFor, HAL_VOICE, parseVoiceConfig, pcmToWav, phonemizeInput } from "./halVoiceModel";

describe("HAL_VOICE", () => {
  it("loads the denoised HAL model from a pinned upstream commit", () => {
    expect(HAL_VOICE.model).toMatch(
      /^https:\/\/raw\.githubusercontent\.com\/dividebysandwich\/piper-voice-models\/[0-9a-f]{40}\/HAL9000-denoised\/en_US-hal_6409-medium\.onnx$/,
    );
    expect(HAL_VOICE.config).toBe(`${HAL_VOICE.model}.json`);
  });

  it("pins the phonemizer files to a fixed version", () => {
    expect(HAL_VOICE.phonemizerWasm).toMatch(/piper-wasm@1\.0\.0\/build\/piper_phonemize\.wasm$/);
    expect(HAL_VOICE.phonemizerData).toMatch(/piper-wasm@1\.0\.0\/build\/piper_phonemize\.data$/);
  });
});

describe("parseVoiceConfig", () => {
  it("reads sample rate, espeak voice and inference scales", () => {
    const config = parseVoiceConfig({
      audio: { sample_rate: 22050 },
      espeak: { voice: "en-us" },
      inference: { noise_scale: 0.667, length_scale: 1, noise_w: 0.8 },
      num_speakers: 1,
    });
    expect(config).toEqual({ sampleRate: 22050, espeakVoice: "en-us", scales: [0.667, 1, 0.8], multiSpeaker: false });
  });

  it("uses Piper's defaults for missing scales and rejects broken files", () => {
    expect(parseVoiceConfig({ audio: { sample_rate: 16000 }, espeak: { voice: "en-us" } }).scales).toEqual([0.667, 1, 0.8]);
    expect(() => parseVoiceConfig({ espeak: { voice: "en-us" } })).toThrow(/voice config/);
    expect(() => parseVoiceConfig(null)).toThrow(/voice config/);
  });

  it("detects multi-speaker models", () => {
    const config = parseVoiceConfig({ audio: { sample_rate: 22050 }, espeak: { voice: "en-us" }, num_speakers: 3 });
    expect(config.multiSpeaker).toBe(true);
  });
});

describe("espeakVoiceFor", () => {
  it("pronounces the text in the speech language, with HAL's voice", () => {
    expect(espeakVoiceFor("de-DE", "en-us")).toBe("de");
    expect(espeakVoiceFor("en-US", "en-us")).toBe("en-us");
  });

  it("falls back to the model's own language", () => {
    expect(espeakVoiceFor("xx-XX", "en-us")).toBe("en-us");
  });
});

describe("phonemizeInput", () => {
  it("builds the piper_phonemize command line", () => {
    expect(phonemizeInput("en-us", "  Hello, Dave. ")).toEqual([
      "-l",
      "en-us",
      "--input",
      JSON.stringify([{ text: "Hello, Dave." }]),
      "--espeak_data",
      "/espeak-ng-data",
    ]);
  });
});

describe("pcmToWav", () => {
  it("writes a 16-bit mono WAV with clipping", () => {
    const wav = new DataView(pcmToWav(new Float32Array([0, 0.5, 2, -2]), 22050));
    const text = (o: number) => String.fromCharCode(...new Uint8Array(wav.buffer, o, 4));
    expect(text(0)).toBe("RIFF");
    expect(text(8)).toBe("WAVE");
    expect(wav.getUint16(22, true)).toBe(1);
    expect(wav.getUint32(24, true)).toBe(22050);
    expect(wav.getUint32(40, true)).toBe(8);
    expect(wav.byteLength).toBe(44 + 8);
    expect(wav.getInt16(46, true)).toBe(16384);
    expect(wav.getInt16(48, true)).toBe(32767);
    expect(wav.getInt16(50, true)).toBe(-32768);
  });
});

describe("downloadStatus", () => {
  it("shows the overall progress in megabytes", () => {
    expect(downloadStatus(45_000_000, 90_000_000)).toBe("Downloading HAL's voice … 50 % of 90 MB");
  });

  it("works without a known size", () => {
    expect(downloadStatus(12_400_000, 0)).toBe("Downloading HAL's voice … 12 MB");
  });
});
