// src/lib/social/toon/stage/raster.ts
//
// SVG -> pixels with sharp. The drawing gets the slightly wobbly line of a hand here: every pixel is fetched
// from a place that is moved by a smooth, always equal noise. (An SVG noise filter does the same in two
// seconds; baking the tremor into the paths would move every small part on its own.) Letters are laid over it
// untouched, so they stay sharp.
import sharp from 'sharp'
import { PRINT } from './geometry'

const { w: W, h: H } = PRINT
/** Largest push in printed pixels. */
const PUSH = 3.4

let field: { x: Float32Array; y: Float32Array } | null = null

function noise(): { x: Float32Array; y: Float32Array } {
  if (field) return field
  let seed = 11
  const next = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
    return (seed / 0x7fffffff) * 2 - 1
  }
  const layer = (out: Float32Array, cell: number, amp: number): void => {
    const cols = Math.ceil(W / cell) + 2
    const rows = Math.ceil(H / cell) + 2
    const v = Float32Array.from({ length: cols * rows }, next)
    for (let y = 0; y < H; y++) {
      const gy = y / cell
      const iy = gy | 0
      let ty = gy - iy
      ty = ty * ty * (3 - 2 * ty)
      for (let x = 0; x < W; x++) {
        const gx = x / cell
        const ix = gx | 0
        let tx = gx - ix
        tx = tx * tx * (3 - 2 * tx)
        const o = iy * cols + ix
        const a = v[o] + (v[o + 1] - v[o]) * tx
        const b = v[o + cols] + (v[o + cols + 1] - v[o + cols]) * tx
        out[y * W + x] += amp * (a + (b - a) * ty)
      }
    }
  }
  const x = new Float32Array(W * H)
  const y = new Float32Array(W * H)
  for (const out of [x, y]) {
    layer(out, 52, PUSH)
    layer(out, 23, PUSH * 0.45)
  }
  field = { x, y }
  return field
}

function tremble(src: Buffer): Buffer {
  const { x: fx, y: fy } = noise()
  const out = Buffer.allocUnsafe(src.length)
  const row = W * 3
  let o = 0
  let p = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++, p++) {
      let X = x + fx[p]
      let Y = y + fy[p]
      X = X < 0 ? 0 : X > W - 1.001 ? W - 1.001 : X
      Y = Y < 0 ? 0 : Y > H - 1.001 ? H - 1.001 : Y
      const ix = X | 0
      const iy = Y | 0
      const tx = X - ix
      const ty = Y - iy
      const i = iy * row + ix * 3
      const j = i + row
      const a = (1 - tx) * (1 - ty)
      const b = tx * (1 - ty)
      const c = (1 - tx) * ty
      const d = tx * ty
      out[o++] = src[i] * a + src[i + 3] * b + src[j] * c + src[j + 3] * d + 0.5
      out[o++] = src[i + 1] * a + src[i + 4] * b + src[j + 1] * c + src[j + 4] * d + 0.5
      out[o++] = src[i + 2] * a + src[i + 5] * b + src[j + 2] * c + src[j + 5] * d + 0.5
    }
  }
  return out
}

const page = (body: string): Buffer =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 800 1000">${body}</svg>`
  )

/** `drawn` is inked with a trembling hand, `sharp` (letters) is laid over it. */
export async function printPicture(
  layers: { drawn: string; letters: string },
  format: 'jpg' | 'png'
): Promise<Buffer> {
  const plain = await sharp(page(layers.drawn)).flatten({ background: '#fffdf6' }).raw().toBuffer()
  const inked = sharp(tremble(plain), { raw: { width: W, height: H, channels: 3 } }).composite([
    { input: page(layers.letters) },
  ])
  return format === 'png'
    ? inked.png({ compressionLevel: 8, palette: false }).toBuffer()
    : inked.jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: false }).toBuffer()
}
