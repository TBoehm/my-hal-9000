import { eyeAction, eyeLabel } from "./eyeAction";

describe("eyeAction", () => {
  it("switches HAL on when it is off", () => {
    expect(eyeAction("off")).toBe("power-on");
  });

  it("switches HAL off while it is listening", () => {
    expect(eyeAction("listening")).toBe("power-off");
  });

  it("interrupts HAL while it is thinking or speaking (a second tap then switches it off)", () => {
    expect(eyeAction("thinking")).toBe("interrupt");
    expect(eyeAction("speaking")).toBe("interrupt");
  });
});

describe("eyeLabel", () => {
  it("says what a tap on the eye will do", () => {
    expect(eyeLabel("off")).toBe("Switch HAL on");
    expect(eyeLabel("listening")).toBe("Switch HAL off");
    expect(eyeLabel("speaking")).toBe("Interrupt HAL");
  });
});
