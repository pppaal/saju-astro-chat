/**
 * The red table or floor of a drawing without a face runs out of the picture on both sides. A field is
 * wider than the picture, so the ground goes on beside it, or a phone would stand on a cut-off block.
 */
import { SEAL, INK } from '@/lib/social/cardDesign/ink/tokens'
import { FACE_ART_SIZE, thingSrc, topArtLayers, type Drawn, type ThingName } from './faceArt'

/** At the edge of the picture, in its own pixels from the top: where the line starts and where the red. */
export interface GroundEdge {
  line: number
  red: number
}
export interface Ground {
  left: GroundEdge
  right: GroundEdge
}

/** Read from the drawings of FACE_ART_VERSION v1; a test compares them. */
export const GROUND: Readonly<Record<ThingName, Ground>> = {
  older: { left: { line: 535, red: 543 }, right: { line: 532, red: 540 } },
  friend: { left: { line: 548, red: 555 }, right: { line: 545, red: 552 } },
  self: { left: { line: 570, red: 578 }, right: { line: 567, red: 574 } },
  newer: { left: { line: 558, red: 566 }, right: { line: 557, red: 564 } },
  nobody: { left: { line: 563, red: 563 }, right: { line: 559, red: 559 } },
  cups: { left: { line: 500, red: 507 }, right: { line: 495, red: 503 } },
  purse: { left: { line: 470, red: 478 }, right: { line: 465, red: 473 } },
  clock: { left: { line: 520, red: 528 }, right: { line: 515, red: 523 } },
  desk: { left: { line: 95, red: 103 }, right: { line: 92, red: 100 } },
}

/** The leash is held by somebody outside the picture: this one stands at the right edge of its field. */
export const standsAtTheRight = (art: Drawn): boolean => topArtLayers(art)[0] === thingSrc('self')

export function groundOf(art: Drawn): Ground | null {
  const [src] = topArtLayers(art)
  const thing = (Object.keys(GROUND) as ThingName[]).find((name) => thingSrc(name) === src)
  return thing ? GROUND[thing] : null
}

const part = (y: number) => `${((100 * y) / FACE_ART_SIZE.height).toFixed(2)}%`

/** The same ground as a background for CSS, left half and right half, as high as the picture. */
export function groundBackground({ left, right }: Ground): string {
  const side = ({ line, red }: GroundEdge, at: 'left' | 'right') =>
    `linear-gradient(transparent ${part(line)}, ${INK} ${part(line)} ${part(red)}, ${SEAL} ${part(red)}) ${at} / 50% 100% no-repeat`
  return `${side(left, 'left')}, ${side(right, 'right')}`
}
