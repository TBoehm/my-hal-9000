import { classifyMediaError, deviceLabel, mediaErrorMessage, permissionPrompt } from "./mediaAccess";

describe("deviceLabel", () => {
  it("names the device and its state in plain words", () => {
    expect(deviceLabel("mic", "off")).toBe("Mic off");
    expect(deviceLabel("mic", "on")).toBe("Mic on");
    expect(deviceLabel("camera", "starting")).toBe("Camera …");
    expect(deviceLabel("camera", "blocked")).toBe("Camera blocked");
  });
});

describe("permissionPrompt", () => {
  it("asks on the first start while the microphone is not yet allowed", () => {
    expect(permissionPrompt({ onboarded: false, mic: "prompt" })).toBe("ask");
    expect(permissionPrompt({ onboarded: false, mic: "unknown" })).toBe("ask");
  });

  it("does not ask again once the person has seen the prompt", () => {
    expect(permissionPrompt({ onboarded: true, mic: "prompt" })).toBe("none");
  });

  it("does not ask when the microphone is already allowed", () => {
    expect(permissionPrompt({ onboarded: false, mic: "granted" })).toBe("none");
  });

  it("explains how to unblock a denied microphone, every time", () => {
    expect(permissionPrompt({ onboarded: true, mic: "denied" })).toBe("blocked");
    expect(permissionPrompt({ onboarded: false, mic: "denied" })).toBe("blocked");
  });
});

describe("classifyMediaError", () => {
  it("recognises the getUserMedia error names", () => {
    expect(classifyMediaError({ name: "NotAllowedError" })).toBe("blocked");
    expect(classifyMediaError({ name: "SecurityError" })).toBe("blocked");
    expect(classifyMediaError({ name: "NotFoundError" })).toBe("missing");
    expect(classifyMediaError({ name: "OverconstrainedError" })).toBe("missing");
    expect(classifyMediaError({ name: "NotReadableError" })).toBe("busy");
    expect(classifyMediaError(new Error("boom"))).toBe("other");
    expect(classifyMediaError("weird")).toBe("other");
  });
});

describe("mediaErrorMessage", () => {
  it("tells the person what to do for each failure", () => {
    expect(mediaErrorMessage("mic", "blocked")).toMatch(/microphone is blocked.*address bar/i);
    expect(mediaErrorMessage("camera", "missing")).toMatch(/no camera found/i);
    expect(mediaErrorMessage("camera", "busy")).toMatch(/another app/i);
  });
});
