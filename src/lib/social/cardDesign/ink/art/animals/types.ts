// One zodiac drawing: the flat second-ink silhouette and the pen layer, on a 600x600 canvas, facing left.
// Pen markup may use C_INK (line colour) and C_DARK (pupils, nostrils, stripes) from ../svg.
export interface AnimalArt {
  accent: string
  ink: string
  /** tremor seed: same seed, same wobble on every render */
  seed: number
}
