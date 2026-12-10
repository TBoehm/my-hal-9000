/**
 * Precomputes a convex-lens ("fisheye") lookup table: for every output pixel
 * of a size×size image, the index of the source pixel to sample, or -1
 * outside the circular lens. The centre is magnified and the periphery
 * compressed – like the curved reflections on HAL's glass lens.
 */
export function buildLensMap(size: number, strength: number): Int32Array {
  const map = new Int32Array(size * size);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const r2 = dx * dx + dy * dy;
      if (r2 > 1) {
        map[y * size + x] = -1;
        continue;
      }
      const scale = (1 + strength * r2) / (1 + strength);
      const sx = clamp(Math.floor(half + dx * scale * half), size);
      const sy = clamp(Math.floor(half + dy * scale * half), size);
      map[y * size + x] = sy * size + sx;
    }
  }
  return map;
}

const clamp = (v: number, size: number) => Math.min(size - 1, Math.max(0, v));
