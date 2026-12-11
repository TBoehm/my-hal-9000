import { parseModelList, mapStopReason } from "./openRouterModels";

describe("parseModelList", () => {
  it("keeps text-output chat models, sorted by name", () => {
    const list = parseModelList({
      data: [
        { id: "openai/gpt-6-luna", name: "OpenAI: GPT-6 Luna", architecture: { output_modalities: ["text"] } },
        { id: "x/image-gen", name: "X: Image", architecture: { output_modalities: ["image"] } },
        { id: "anthropic/claude-sonnet-5.5", name: "Anthropic: Claude Sonnet 5.5" },
        { name: "broken" },
      ],
    });
    expect(list).toEqual([
      { id: "anthropic/claude-sonnet-5.5", name: "Anthropic: Claude Sonnet 5.5" },
      { id: "openai/gpt-6-luna", name: "OpenAI: GPT-6 Luna" },
    ]);
  });

  it("returns an empty list for unexpected payloads", () => {
    expect(parseModelList(null)).toEqual([]);
    expect(parseModelList({ data: "nope" })).toEqual([]);
  });
});

describe("mapStopReason", () => {
  it("maps OpenAI-style finish reasons to the app's stop reasons", () => {
    expect(mapStopReason("stop")).toBe("end_turn");
    expect(mapStopReason("length")).toBe("max_tokens");
    expect(mapStopReason("content_filter")).toBe("refusal");
    expect(mapStopReason(undefined)).toBeNull();
  });
});
