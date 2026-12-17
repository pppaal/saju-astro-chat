// The 60-day cycle (sexagenary days) as a ring of 60 dots, each in the colour of that day's stem element.
// Day 1 (甲子) sits at the top. Used on cycle-restart days and in Stories. Original drawing, 600x600.
import { ELEMENT_INK, type Element } from '../tokens'
import { plate, type Inks } from './svg'

const STEM_EL: Element[] = [
  'wood',
  'wood',
  'fire',
  'fire',
  'earth',
  'earth',
  'metal',
  'metal',
  'water',
  'water',
]

/** `today` is the 0-based index in the cycle (0 = 甲子). */
export function sixtyRingSvg(inks: Inks, today: number, size = 600): string {
  const c = 300
  const R = 250
  let accent = ''
  let ink = `<circle cx="${c}" cy="${c}" r="${R + 34}" stroke-width="4"/>`
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * Math.PI * 2 - Math.PI / 2
    const x = c + Math.cos(a) * R
    const y = c + Math.sin(a) * R
    const on = k === today
    const r = on ? 19 : 10
    accent += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${ELEMENT_INK[STEM_EL[k % 10]]}"/>`
    ink += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" stroke-width="${on ? 6 : 3.5}"/>`
    if (k % 10 === 0) {
      // a tick every ten days (one full round of the ten stems)
      const x1 = c + Math.cos(a) * (R + 22)
      const y1 = c + Math.sin(a) * (R + 22)
      const x2 = c + Math.cos(a) * (R + 46)
      const y2 = c + Math.sin(a) * (R + 46)
      ink += `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke-width="${on ? 7 : 4}"/>`
    }
  }
  return plate({
    w: 600,
    h: 600,
    accent,
    ink,
    inks,
    stroke: 4,
    seed: 60,
    wobble: 2.4,
    register: 'translate(3 2)',
  }).replace('width="600" height="600"', `width="${size}" height="${size}"`)
}
