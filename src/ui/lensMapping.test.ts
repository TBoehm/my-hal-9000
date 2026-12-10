import { buildLensMap } from "./lensMapping";

const idx = (size: number, x: number, y: number) => y * size + x;

describe("buildLensMap", () => {
  const size = 64;
  const map = buildLensMap(size, 0.6);

  it("has one entry per output pixel", () => {
    expect(map).toHaveLength(size * size);
  });

  it("maps the centre to (almost) the centre", () => {
    const c = size / 2;
    const src = map[idx(size, c, c)]!;
    expect(Math.abs((src % size) - c)).toBeLessThanOrEqual(1);
    expect(Math.abs(Math.floor(src / size) - c)).toBeLessThanOrEqual(1);
  });

  it("leaves pixels outside the lens circle empty (-1)", () => {
    expect(map[idx(size, 0, 0)]).toBe(-1);
    expect(map[idx(size, size - 1, size - 1)]).toBe(-1);
  });

  it("compresses the periphery like a convex mirror (fisheye)", () => {
    // halfway to the edge in the output samples from further out than halfway in the source
    const c = size / 2;
    const out = map[idx(size, c + size / 4, c)]!;
    const flat = buildLensMap(size, 0)[idx(size, c + size / 4, c)]!;
    expect(out % size).toBeLessThan(flat % size);
  });

  it("is the identity inside the circle without distortion", () => {
    const flat = buildLensMap(size, 0);
    expect(flat[idx(size, 40, 30)]).toBe(idx(size, 40, 30));
  });

  it("never points outside the source image", () => {
    expect(Math.max(...map)).toBeLessThan(size * size);
  });
});
