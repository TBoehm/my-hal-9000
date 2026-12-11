import { downloadStatus } from "./piperProgress";

describe("downloadStatus", () => {
  it("reports the voice download in whole percent", () => {
    expect(downloadStatus({ url: "https://huggingface.co/x/de_DE-thorsten-medium.onnx", loaded: 417, total: 1000 })).toBe(
      "Downloading HAL's voice … 42 %",
    );
  });

  it("ignores events without a known size and Piper's own inference progress", () => {
    expect(downloadStatus({ url: "https://huggingface.co/x.onnx", loaded: 5, total: 0 })).toBeNull();
    expect(downloadStatus({ url: "tts://inference-progress", loaded: 1, total: 2 })).toBeNull();
  });
});
