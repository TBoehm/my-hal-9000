// @vitest-environment jsdom
import { MediaControls } from "./mediaControls";

function setup() {
  document.body.innerHTML = `
    <div id="live" hidden><span data-live="mic" hidden></span><span data-live="camera" hidden></span></div>
    <button id="mic"><span class="label"></span></button>
    <button id="cam"><span class="label"></span></button>`;
  const q = (s: string) => document.querySelector<HTMLElement>(s)!;
  return { controls: new MediaControls({ mic: q("#mic"), camera: q("#cam"), live: q("#live") }), q };
}

describe("MediaControls", () => {
  it("starts with both devices off and nothing live", () => {
    const { q } = setup();
    expect(q("#mic").dataset.device).toBe("off");
    expect(q("#mic").getAttribute("aria-pressed")).toBe("false");
    expect(q("#mic .label").textContent).toBe("Mic off");
    expect(q("#cam .label").textContent).toBe("Camera off");
    expect(q("#live").hidden).toBe(true);
  });

  it("shows each device's own state and the live badge for what is recording", () => {
    const { controls, q } = setup();
    controls.set("mic", "on");
    expect(q("#mic").dataset.device).toBe("on");
    expect(q("#mic").getAttribute("aria-pressed")).toBe("true");
    expect(q("#mic .label").textContent).toBe("Mic on");
    expect(q("#live").hidden).toBe(false);
    expect(q('[data-live="mic"]').hidden).toBe(false);
    expect(q('[data-live="camera"]').hidden).toBe(true);
    expect(q("#cam .label").textContent).toBe("Camera off");

    controls.set("camera", "on");
    expect(q('[data-live="camera"]').hidden).toBe(false);

    controls.set("mic", "off");
    controls.set("camera", "blocked");
    expect(q("#cam .label").textContent).toBe("Camera blocked");
    expect(q("#live").hidden).toBe(true);
  });

  it("remembers the current state", () => {
    const { controls } = setup();
    controls.set("camera", "starting");
    expect(controls.state("camera")).toBe("starting");
    expect(controls.state("mic")).toBe("off");
  });
});
