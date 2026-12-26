// The pictures of the thirteen kinds of days for link previews: the small drawings, because a preview in a
// chat is small too. The program that draws the preview reads no WebP, so it gets PNG.
//
// Read from public/. next.config.ts ships the files with the pictures that are drawn on request. A file that
// can't be read never costs the preview: null, and the caller draws the mark instead.
import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import type { SharedAct } from '@/lib/calendar-engine/plain/plainTypes'
import type { drawnState } from '@/lib/calendar-engine/plain/plainWords'
import { kindArtFile } from '@/components/site/kindArtFiles'
import { KIND_SIGN, kindSign } from '@/components/site/kindSign'
import { logger } from '@/lib/logger'
import { INK, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import type { CardArt } from './pageCardArt'

type State = ReturnType<typeof drawnState>

/** The ground of a picture tells the mark of the day: --site-day-* in components/site/tokens.css. */
export const DAY_GROUND: Record<State, string> = {
  good: '#eddcb8',
  best: '#d9b365',
  easy: '#ccd3d7',
  none: '#ebe3d3',
}

/** The edge around a sign: --site-sheet there. */
export const SIGN_EDGE = '#f8f3e8'

/** The coloured half of a link preview. The drawing stands on its lower edge, the sign above it. */
const HALF = { width: 488, height: 630 }

/**
 * A picture with a clear ground, `side` wide and high. The one of a whole day is as large as the coloured half
 * of the preview and has its cross or tick; a thing for another day is faded, as on our pages.
 */
export async function kindArt(
  { kind, young }: Pick<SharedAct, 'kind' | 'young'>,
  state: State,
  side: number | 'half'
): Promise<CardArt | null> {
  if (kind === 'any') return null
  try {
    const name = kindArtFile(kind, 'small', young)
    const file = path.join(/* turbopackIgnore: true */ process.cwd(), 'public', name)
    const drawing = await readFile(file)
    const [width, height] = side === 'half' ? [HALF.width, HALF.height] : [side, side]
    const png =
      side === 'half'
        ? await onHalf(drawing, kindSign(kind, state))
        : await sharp(drawing).resize(side, side).png().toBuffer()
    return {
      src: `data:image/png;base64,${png.toString('base64')}`,
      width,
      height,
      ground: DAY_GROUND[state],
      above: 0,
    }
  } catch (error) {
    logger.warn('[share] picture of a kind of day not readable', { kind, error: String(error) })
    return null
  }
}

type Sign = ReturnType<typeof kindSign>

async function onHalf(file: Buffer, sign: Sign): Promise<Buffer> {
  const { width, height } = HALF
  let drawing = sharp(file).ensureAlpha().resize(width, width)
  if (sign === 'cross') drawing = drawing.modulate({ saturation: 0.35 })
  const faded = await drawing.png().toBuffer()
  const input =
    sign === 'cross'
      ? await sharp(faded).linear([1, 1, 1, 0.5], [0, 0, 0, 0]).png().toBuffer()
      : faded
  return sharp({ create: { width, height, channels: 4, background: '#0000' } })
    .composite([
      { input, left: 0, top: height - width },
      ...(sign ? [{ input: signSvg(sign), left: 0, top: 0 }] : []),
    ])
    .png()
    .toBuffer()
}

function signSvg(sign: keyof typeof KIND_SIGN.shape): Buffer {
  const {
    shape,
    at: { preview },
  } = KIND_SIGN
  const line = (color: string, width: number) =>
    `<path d="${shape[sign]}" stroke="${color}" stroke-width="${width}"/>`
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${preview.box}" width="${HALF.width}" height="${HALF.height}"><g transform="${preview.at}" fill="none" stroke-linecap="round" stroke-linejoin="round">${line(SIGN_EDGE, preview.paper)}${line(sign === 'cross' ? INK : SEAL, preview.ink)}</g></svg>`
  )
}
