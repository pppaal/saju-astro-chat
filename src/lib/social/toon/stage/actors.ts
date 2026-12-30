// src/lib/social/toon/stage/actors.ts
//
// People on the stage: where their head, mouth and hands are in the picture, and how they are drawn.
import { ART } from '../art'
import { drawArms, type ArmsArt } from '../art/arms'
import { INK, at } from '../art/kit'
import { PROPS } from '../art/props'
import { TOON_PLANETS, type Box, type ToonActor, type ToonCharacter, type ToonWho } from '../types'
import type { Oval } from './geometry'
import { cleanText, fitBlock, letters } from './text'

export interface Figure {
  actor: ToonActor
  art: ToonCharacter
  /** base of the neck in the picture */
  x: number
  y: number
  s: number
  toward: 1 | -1
  /** the whole person leans a little (degrees), so that two pictures of one face are not the same */
  lean?: number
}

const PLANETS: ReadonlySet<string> = new Set(TOON_PLANETS)

/** Half the width of the face itself, without ears, horns, hair and rings. */
export function cheek(who: ToonWho, art: ToonCharacter): number {
  const half = art.headBox.w / 2
  return PLANETS.has(who) ? Math.min(118, half * 0.92) : Math.min(94, half * 0.95)
}

/** A point of the character in the picture. Who hangs is turned upside down. */
export function spot(f: Figure, x: number, y: number): [number, number] {
  const k = f.art.hangs ? -f.s : f.s
  return [f.x + k * x, f.y + k * y]
}

const boxOf = (f: Figure, b: Box): Box => {
  const [x1, y1] = spot(f, b.x, b.y)
  const [x2, y2] = spot(f, b.x + b.w, b.y + b.h)
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  }
}

export const headBox = (f: Figure): Box => boxOf(f, f.art.headBox)

export function headOval(f: Figure, k = 0.97): Oval {
  const b = headBox(f)
  return { x: b.x + b.w / 2, y: b.y + b.h / 2, rx: (b.w / 2) * k, ry: (b.h / 2) * k }
}

/** Eyes, nose and mouth: nothing may ever lie on this. Never larger than the head itself. */
export function faceOval(f: Figure): Oval {
  const [mx, my] = f.art.mouth
  const [x, y] = spot(f, mx, my - 62)
  const rx = (cheek(f.actor.who, f.art) - 4) * f.s
  const ry = 96 * f.s
  const h = headBox(f)
  const top = Math.max(y - ry, h.y)
  const low = Math.min(y + ry, h.y + h.h)
  return { x, y: (top + low) / 2, rx, ry: (low - top) / 2 }
}

export type TipKind = 'side' | 'chin' | 'top'
export interface Tip {
  at: [number, number]
  kind: TipKind
}

/** Places a tail may point to: beside the mouth, under the chin, the top of the head. */
export function tips(f: Figure): Tip[] {
  const { mouth, headBox: h } = f.art
  const c = cheek(f.actor.who, f.art)
  return [
    { at: spot(f, mouth[0] - c - 8, mouth[1] - 14), kind: 'side' },
    { at: spot(f, mouth[0] + c + 8, mouth[1] - 14), kind: 'side' },
    { at: spot(f, mouth[0], Math.max(h.y + h.h, mouth[1] + 44) + 16), kind: 'chin' },
    { at: spot(f, h.x + h.w / 2, h.y - 6), kind: 'top' },
  ]
}

const arms = new Map<string, ArmsArt>()

export function armsOf(actor: ToonActor, art: ToonCharacter, toward: 1 | -1): ArmsArt {
  const key = `${actor.who}|${actor.arms ?? 'rest'}|${actor.prop ?? ''}|${toward}`
  const known = arms.get(key)
  if (known) return known
  const made = drawArms(art, { arms: actor.arms ?? 'rest', prop: actor.prop, toward })
  if (arms.size > 600) arms.clear()
  arms.set(key, made)
  return made
}

/** Hands and props no bubble should hide. */
export const keepBoxes = (f: Figure): Box[] =>
  armsOf(f.actor, f.art, f.toward).keep.map((b) => boxOf(f, b))

/** Where words are written on what somebody holds: without them the joke is gone. */
export function wordBox(f: Figure): Box | null {
  const a = f.actor
  const what = a.prop && a.propText ? PROPS[a.prop] : undefined
  const box = armsOf(a, f.art, f.toward).keep[0]
  if (!what?.page || !box) return null
  const dx = what.page.x - what.box.x
  const mirrored = what.held !== 'front' && f.toward === -1
  return boxOf(f, {
    x: box.x + (mirrored ? what.box.w - dx - what.page.w : dx),
    y: box.y + what.page.y - what.box.y,
    w: what.page.w,
    h: what.page.h,
  })
}

/** What stands beside the body and belongs to it: a flag, a dog, a sword. */
export const asideBoxes = (f: Figure): Box[] => (f.art.aside ?? []).map((b) => boxOf(f, b))

export const figure = (
  actor: ToonActor,
  x: number,
  y: number,
  s: number,
  toward: 1 | -1 = 1
): Figure => ({ actor, art: ART[actor.who], x, y, s, toward })

export type Look = readonly [number, number]

/** Where the eyes go: what the script says, else to the point given, else to us. */
export function lookOf(f: Figure, target?: readonly [number, number]): Look {
  const side = (x: number, y: number): Look => (f.art.hangs ? [-x, -y] : [x, y])
  switch (f.actor.look) {
    case 'us':
      return [0, 0]
    case 'left':
      return side(-0.95, 0)
    case 'right':
      return side(0.95, 0)
    case 'up':
      return side(0, -0.95)
    case 'down':
      return side(0, 0.95)
  }
  if (!target) return [0, 0]
  const o = faceOval(f)
  const dx = target[0] - o.x
  const dy = target[1] - o.y
  const l = Math.hypot(dx, dy) || 1
  return side((dx / l) * 0.95, Math.max(-0.7, Math.min(0.7, (dy / l) * 0.9)))
}

const turned = (f: Figure, draw: () => string): string =>
  at(f.x, f.y, f.s, draw, (f.art.hangs ? 180 : 0) + (f.lean ?? 0))

export const drawBody = (f: Figure): string => turned(f, f.art.body)
export const drawHead = (f: Figure, look: Look): string =>
  turned(f, () => f.art.head(f.actor.face, look))

/** The words on the thing somebody holds, or null when they do not fit. */
function writingOf(a: ToonActor, upsideDown = false): string | null {
  if (!a.propText) return ''
  const page = a.prop ? PROPS[a.prop].page : undefined
  if (!page) return null
  const { text } = cleanText('shout', a.propText.toUpperCase())
  const b = fitBlock('shout', text, page, 64, 19, 4)
  if (!b) return null
  const [x, y] = [page.x + page.w / 2, page.y + page.h / 2]
  // who hangs from the ceiling still holds a sheet so that we can read it
  return at(x, y, 1, () => letters(b, 0, -b.h / 2, { fill: page.ink ?? INK }), upsideDown ? 180 : 0)
}
/** In words a writer can act on. */
export function writingProblem(a: ToonActor): string | null {
  if (!a.propText) return null
  if (!a.prop || !PROPS[a.prop].page) return `nothing can be written on "${a.prop ?? 'nothing'}"`
  return writingOf(a) === null ? `too many words on the ${a.prop}: "${a.propText}"` : null
}

/** Line widths depend on the scale, so arms are drawn again here. */
export const drawFront = (f: Figure): string =>
  turned(
    f,
    () =>
      drawArms(f.art, {
        arms: f.actor.arms ?? 'rest',
        prop: f.actor.prop,
        writing: writingOf(f.actor, f.art.hangs) ?? '',
        toward: f.toward,
      }).front
  )
