// The drawings of the main screen, for link previews. Printed for the colour of their band, so each comes
// with it. The files are WebP, which the drawing program cannot read; it gets a PNG.
//
// Reads public/, so only for pictures that are made at build time (`dynamic = 'force-static'`).
import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { HOME_ART, HOME_ART_FOLDER } from '@/components/home/art'
import type { CardArt } from './pageCardArt'

/** The ground as --site-el-* in components/site/tokens.css. The two cards are cut off below: they stand on the edge. */
const BAND = {
  calendar: { ground: '#2f5c94', width: 440, above: 56 },
  teapot: { ground: '#7ba57c', width: 420, above: 64 },
  cards: { ground: '#b03f2c', width: 448, above: 0 },
  goat: { ground: '#d3a440', width: 340, above: 56 },
  two: { ground: '#cfd8de', width: 440, above: 56 },
} as const satisfies Record<keyof typeof HOME_ART, Omit<CardArt, 'src' | 'height'>>

/** A drawing of the main screen, as wide as the right half of a card has room for. */
export async function bandArt(name: keyof typeof HOME_ART): Promise<CardArt> {
  const [width, height] = HOME_ART[name]
  const band = BAND[name]
  const file = path.join(process.cwd(), 'public', HOME_ART_FOLDER, `${name}.webp`)
  const png = await sharp(await readFile(file))
    .png()
    .toBuffer()
  return {
    src: `data:image/png;base64,${png.toString('base64')}`,
    ...band,
    height: Math.round((band.width * height) / width),
  }
}
