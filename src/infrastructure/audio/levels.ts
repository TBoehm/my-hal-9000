export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / samples.length);
}

/** Maps a 0..1 sensitivity slider to a minimum speech RMS threshold. */
export function sensitivityToThreshold(sensitivity: number): number {
  const s = Math.min(1, Math.max(0, sensitivity));
  return 0.045 - s * 0.037; // 0 → 0.045 (needs loud speech), 1 → 0.008
}
