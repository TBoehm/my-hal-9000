import { SseLineParser, readChunk } from "./openRouterStream";

describe("SseLineParser", () => {
  it("emits data payloads across chunk boundaries and ignores comments", () => {
    const p = new SseLineParser();
    expect(p.push(': OPENROUTER PROCESSING\n\ndata: {"a"')).toEqual([]);
    expect(p.push(':1}\n\ndata: {"b":2}\r\n\n')).toEqual(['{"a":1}', '{"b":2}']);
    expect(p.push("data: [DONE]\n\n")).toEqual(["[DONE]"]);
  });
});

describe("readChunk", () => {
  it("extracts text deltas and the finish reason", () => {
    expect(readChunk('{"choices":[{"delta":{"content":"Hi"},"finish_reason":null}]}')).toEqual({ text: "Hi" });
    expect(readChunk('{"choices":[{"delta":{},"finish_reason":"stop"}]}')).toEqual({ text: "", finish: "stop" });
  });

  it("ignores reasoning-only deltas, [DONE] and malformed lines", () => {
    expect(readChunk('{"choices":[{"delta":{"reasoning":"hmm"}}]}')).toEqual({ text: "" });
    expect(readChunk("[DONE]")).toEqual({ text: "" });
    expect(readChunk("not json")).toEqual({ text: "" });
  });

  it("surfaces mid-stream errors", () => {
    expect(readChunk('{"error":{"code":502,"message":"Provider down"}}')).toEqual({ text: "", error: "Provider down" });
  });
});
