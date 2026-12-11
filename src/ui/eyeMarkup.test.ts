import html from "../../index.html?raw";
import css from "./styles.css?raw";

/** Returns the declarations of the first rule whose selector is exactly `selector`. */
function rule(selector: string): string | undefined {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
}

describe("eye markup and styles", () => {
  const layers = [...new Set([...html.matchAll(/class="(eye__[\w-]+)/g)].map((m) => m[1]))];

  it("finds the eye layers in the markup", () => {
    expect(layers).toContain("eye__reflection");
    expect(layers.length).toBeGreaterThan(5);
  });

  it.each(layers)("styles the %s layer", (layer) => {
    expect(rule(`.${layer}`)).toBeDefined();
  });

  it("stretches the camera reflection over the whole glass, softly masked", () => {
    const decl = rule(".eye__reflection") ?? "";
    expect(decl).toMatch(/position:\s*absolute/);
    expect(decl).toMatch(/inset:\s*0/);
    expect(decl).toMatch(/width:\s*100%/);
    expect(decl).toMatch(/height:\s*100%/);
    expect(decl).toMatch(/mask-image:\s*radial-gradient/);
  });

  it.each([".eye__iris", ".eye__pupil"])("keeps the lens core %s see-through so the reflection shows", (selector) => {
    const decl = rule(selector) ?? "";
    expect(decl).toMatch(/mix-blend-mode:\s*screen/);
    // No fully opaque colour stops in the core's gradient.
    expect(decl).not.toMatch(/#[0-9a-f]{6}\b/i);
  });
});
