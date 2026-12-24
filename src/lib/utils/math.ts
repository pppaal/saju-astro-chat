/**
 * The clamp of the scoring code. It catches NaN on purpose: a plain
 * Math.max(0, Math.min(1, NaN)) stays NaN and shows up later as a broken score.
 */

/** Clamp `value` into `[min, max]`. Returns 0 when value is NaN/Infinity. */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0
  if (value < min) return min
  if (value > max) return max
  return value
}
