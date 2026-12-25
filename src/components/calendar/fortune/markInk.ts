/**
 * The inks of the three day marks: ochre for a good day, red for the best one, blue for a day to take
 * it easy. The same flat colours as the drawings on the home page and on our cards, never used for
 * text. A mark also has its own shape and an ink outline, so nobody has to tell the colours apart.
 *
 * Set on the root of everything that draws marks (the calendar, its frame, the example month):
 *   <div style={markInk} …>
 */
import type { CSSProperties } from 'react'
import { ELEMENT_INK, SEAL } from '@/lib/social/cardDesign/ink/tokens'

const { earth, water } = ELEMENT_INK

export const markInk = {
  // The marks themselves.
  '--fc-sun': earth,
  '--fc-star': SEAL,
  '--fc-cloud': `${water}80`,
  // The tint of the day behind them. The best day is clearly deeper than a good one (owner T1).
  '--fc-good': `${earth}47`,
  '--fc-best': `${earth}c2`,
  '--fc-easy': `${water}42`,
} as CSSProperties
