// src/lib/social/product/picture.ts
//
// Draws the example card. Called by src/lib/social/toon/pipeline/picture.ts for the public picture route.

import type { ProductCard } from './types'

/** JPEG, 1080 x 1350. null: there is nothing to draw yet. */
export async function productPictureJpeg(_card: ProductCard): Promise<Buffer | null> {
  return null
}
