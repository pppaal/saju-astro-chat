// src/lib/social/toon/stage/pages.ts
//
// The pictures of one post: the cover with the hook, the panels, the grid of twelve, the card choice.
// Everything here is plain and quick; the pixels are made in index.ts.
import { INK, PAPER, RED, WHITE, fill, line, oval, roundRect, shape, withWeight } from '../art/kit'
import { GROUND, drawPlace } from '../art/places'
import {
  TOON_ANIMALS,
  type Box,
  type ToonActor,
  type ToonAnimal,
  type ToonFace,
  type ToonGround,
  type ToonPanel,
  type ToonPick,
  type ToonScript,
  type ToonStrip,
  type ToonTwelve,
  type ToonTwelveKind,
  type ToonWho,
} from '../types'
import { cheek, drawBody, drawHead, faceOval, figure, headBox } from './actors'
import { drawBubbles } from './bubbles'
import { BACK, cardAt } from './cards'
import { LINES_BEHIND, twelveHeads } from './heads'
import { BORN, YEARS } from './names'
import { FIELD, bottom, boxInOval, dice, right, touches } from './geometry'
import { poster } from './poster'
import {
  cardScene,
  groundFor,
  panelLayers,
  people2layers,
  safe,
  type Layers,
  type PanelInput,
} from './scenes'
import { block, breaks, cleanText, letters, type Block } from './text'

const EDGE = 18
const FRAME = 11
const FOOT = 54

export interface Page {
  drawn: string
  letters: string
  problems: string[]
}

export const pictureCount = (s: ToonScript): number => {
  switch (s.format) {
    case 'strip':
      return 1 + s.panels.length
    case 'spot':
      return 1
    case 'twelve':
      return (s.allTwelve ? 1 : 0) + (s.star ? 3 : 2)
    case 'pick':
      return 1 + s.cards.length
  }
}

/**
 * The line under the last picture: our name and nothing else. A long address with "free" in it reads like an
 * advertisement; the page that fits the comic stands in the text of the post.
 */
export const SITE = 'destinypal.com'

/* ------------------------------------------------------------------ frame */

const inner = (foot: boolean): Box => ({
  x: EDGE,
  y: EDGE,
  w: FIELD.w - 2 * EDGE,
  h: FIELD.h - EDGE - (foot ? FOOT : EDGE),
})

/** Paper around the panel, the thick black frame, the names on it, and under the last picture the address. */
function finish(layers: Layers, box: Box, below: string | null): Page {
  const mask = fill(
    `M-20 -20H820V1020H-20ZM${box.x} ${box.y}V${bottom(box)}H${right(box)}V${box.y}Z`,
    WHITE
  )
  const frame = `<path d="${roundRect(box.x, box.y, box.w, box.h, 5)}" fill="none" stroke="${INK}" stroke-width="${FRAME}" stroke-linejoin="round"/>`
  const foot = below
    ? letters(block('talk', [below], 33), FIELD.w / 2, bottom(box) + 18, { fill: INK })
    : ''
  const defs = [...new Set(layers.who)]
    .map((w) => figure({ who: w, face: 'calm' }, 0, 0, 1).art.defs ?? '')
    .join('')
  return {
    drawn: (defs ? `<defs>${defs}</defs>` : '') + layers.ink + mask + frame + (layers.over ?? ''),
    letters: layers.letters + foot,
    problems: layers.problems,
  }
}

/* ------------------------------------------------------------------ moods */

const LOUD: Record<ToonFace, number> = {
  panic: 10,
  shock: 9.5,
  love: 8,
  cry: 8,
  angry: 8,
  grin: 7.5,
  smug: 7,
  suspicious: 6.5,
  dead_inside: 6.5,
  worried: 6,
  happy: 5.5,
  deadpan: 5,
  sleepy: 4,
  calm: 2,
}

const actorsOf = (p: ToonPanel): ToonActor[] => {
  switch (p.scene) {
    case 'stage':
      return p.actors
    case 'split':
      return p.halves.map((h) => h.actor)
    case 'chat':
      return []
    default:
      return p.actor ? [p.actor] : []
  }
}

/** Small heads in a chat have no face in the script: take it from the words, then from the story. */
function moodFrom(panels: readonly ToonPanel[], at0: number) {
  return (who: ToonWho, text: string): ToonFace => {
    const t = text.toLowerCase()
    if (/\b(haha|lol|lmao)\b/.test(t)) return 'grin'
    if (/<3|\blove\b|\bmiss you\b/.test(t)) return 'love'
    if (/\?!|!\?|\bwhat\?|!!/.test(t)) return 'shock'
    if (/\bsorry\b|\boops\b|\bplease\b/.test(t)) return 'worried'
    if (/^(ok|k|fine|sure|no|yes|seen|noted)\.?$/.test(t)) return 'deadpan'
    const near = [at0 + 1, at0 - 1, at0 + 2, at0 - 2]
    for (const i of near) {
      const a = panels[i] && actorsOf(panels[i]).find((x) => x.who === who)
      if (a) return a.face
    }
    if (text.length > 3 && text === text.toUpperCase() && /[A-Z]/.test(text)) return 'angry'
    if (text.endsWith('?')) return 'suspicious'
    return 'smug'
  }
}

/* ------------------------------------------------------------------ cover */

const COVER_GROUNDS: Record<ToonStrip['series'], readonly ToonGround[]> = {
  tarot: ['night', 'red', 'pink', 'yellow'],
  animals: ['red', 'yellow', 'green', 'blue'],
  sky: ['blue', 'night', 'yellow', 'pink'],
}
/** The cover never shows the very picture that follows it: another face of the same size of feeling. */
const TWIN: Record<ToonFace, ToonFace> = {
  panic: 'shock',
  shock: 'panic',
  cry: 'worried',
  worried: 'panic',
  angry: 'shock',
  grin: 'smug',
  smug: 'grin',
  love: 'happy',
  happy: 'grin',
  suspicious: 'angry',
  dead_inside: 'shock',
  deadpan: 'suspicious',
  sleepy: 'dead_inside',
  calm: 'smug',
}

const COVER_ARMS: ReadonlySet<string> = new Set(['hands_up', 'facepalm', 'shrug'])

/** Somebody who holds the same thing in at least three pictures: the thing is part of the joke. */
function runningProp(s: ToonStrip, who: ToonWho): Pick<ToonActor, 'arms' | 'prop'> | null {
  const held = s.panels.flatMap(actorsOf).filter((a) => a.who === who && a.prop)
  const first = held[0]
  return first && held.length >= 3 && held.every((a) => a.prop === first.prop)
    ? { arms: first.arms, prop: first.prop }
    : null
}

interface CoverCast {
  actors: ToonActor[]
  ground: ToonGround
}

/** Who stands on the cover: whom the script names, else the one or two people of the story with their strongest face. */
function coverCast(s: ToonStrip, roll: () => number): CoverCast {
  if (s.cover?.actors.length) {
    const actors = s.cover.actors.slice(0, 2)
    return { actors, ground: groundFor(s.cover.ground, actors) }
  }
  const seen = new Map<ToonWho, { count: number; best: ToonActor; loud: number; first: number }>()
  s.panels.forEach((p, i) => {
    // the last picture is the joke: its face is not given away
    const last = i === s.panels.length - 1 && s.panels.length > 3
    for (const a of actorsOf(p)) {
      const loud =
        LOUD[a.face] - (last ? 4 : 0) + (a.arms === 'hands_up' || a.arms === 'shrug' ? 1 : 0)
      const old = seen.get(a.who)
      if (!old) seen.set(a.who, { count: 1, best: a, loud, first: i })
      else {
        old.count++
        if (loud > old.loud) {
          old.best = a
          old.loud = loud
        }
      }
    }
    if (p.scene === 'chat')
      for (const who of new Set([p.me, ...p.messages.map((m) => m.who)])) {
        const old = seen.get(who)
        if (old) old.count++
        else
          seen.set(who, {
            count: 1,
            first: i,
            loud: 3,
            best: {
              who,
              face: moodFrom(s.panels, i)(who, p.messages.find((m) => m.who === who)?.text ?? ''),
            },
          })
      }
  })
  const list = [...seen.values()].sort((a, b) => b.count - a.count || a.first - b.first)
  // two faces only when the story really has two people
  const main = list.slice(0, 2).filter((x, i) => i === 0 || x.count * 1.6 >= list[0].count)
  const actors = main.map(({ best }): ToonActor => {
    const held = runningProp(s, best.who)
    const arms = best.arms && COVER_ARMS.has(best.arms) ? best.arms : undefined
    return {
      who: best.who,
      face: best.face,
      ...(held ?? { arms: main.length === 1 ? arms : undefined }),
    }
  })
  // who hangs from the ceiling needs the place of the letters
  const fit = actors.filter((a) => !figure(a, 0, 0, 1).art.hangs)
  const cast = fit.length ? fit : actors.slice(0, 1)
  // one face that comes back alone in the story would be the same drawing twice
  if (cast.length === 1) {
    const again = (face: ToonFace): boolean =>
      s.panels.some((p) => {
        const list = actorsOf(p)
        return list.length === 1 && list[0].who === cast[0].who && list[0].face === face
      })
    if (again(cast[0].face) && !again(TWIN[cast[0].face]))
      cast[0] = { ...cast[0], face: TWIN[cast[0].face] }
  }
  const next = s.panels[0]?.ground
  const grounds = COVER_GROUNDS[s.series].filter((g) => g !== next)
  return {
    actors: cast,
    ground: groundFor(grounds[Math.floor(roll() * grounds.length)] ?? 'red', cast),
  }
}

function hookCover(
  hook: string,
  cast: CoverCast,
  full: Box,
  roll: () => number,
  names: ReadonlySet<ToonWho>
): Layers {
  const area = safe(full)
  const words = cleanText('shout', hook).text.length
  const top = poster(
    hook,
    { x: area.x, y: area.y + 8, w: area.w, h: words > 22 ? 400 : words > 12 ? 360 : 330 },
    { ground: cast.ground, turn: -3, max: 270, min: 84 }
  )
  const y = bottom(top.box) + 4
  const rest: Box = { x: full.x, y: y - 13, w: full.w, h: bottom(full) - y + 13 }
  const input: PanelInput = { full, area: rest, roll, mood: () => 'calm', names }
  const layers = people2layers(
    { ground: cast.ground, place: 'rays', actors: cast.actors, lines: [] },
    input,
    // hands and what they hold need more room than faces alone
    cast.actors.some((a) => a.prop)
      ? { ceiling: rest.y }
      : cast.actors.length === 1
        ? {
            scales: [2.7, 2.5, 2.3, 2.1, 1.95, 1.8, 1.65, 1.5, 1.35, 1.2, 1.05],
            seats: [36, 70, 110, 160, 210],
            spots: [[[0.5, 0]], [[0.45, 0]], [[0.55, 0]], [[0.4, 0]], [[0.6, 0]]],
            ceiling: rest.y,
            poster: true,
          }
        : {
            scales: [2.05, 1.9, 1.78, 1.66, 1.55, 1.44, 1.33, 1.22, 1.1, 0.98],
            seats: [36, 80, 130, 190],
            spots: [
              [
                [0.27, 0],
                [0.74, 24],
              ],
              [
                [0.27, 24],
                [0.74, 0],
              ],
              [
                [0.25, 0],
                [0.76, 60],
              ],
              [
                [0.34, 0],
                [0.8, 40],
              ],
              [
                [0.2, 40],
                [0.67, 0],
              ],
            ],
            ceiling: rest.y,
            poster: true,
          }
  )
  return {
    ...layers,
    letters: top.svg + layers.letters,
    problems: [...top.problems.map((p) => `hook: ${p}`), ...layers.problems],
  }
}

/* ------------------------------------------------------------------ twelve */

const YEAR_NOTE = [
  'The year starts at Lunar New Year. Born before it,',
  'in January or February? Take the animal before.',
]
const NAME_SIZE = 50
const YEAR_SIZE = 37
const YEAR_GAP = 9
/** Under the first six: nobody should think that the own animal is missing. */
const NEXT_SIX = 'The other six: swipe'

interface CellFit {
  s: number
  x: number
  y: number
  text: Block
  box: Box
  price: number
}

/** Room around the words, by kind; a search bar needs a place for its magnifying glass. */
const CELL_PAD: Record<ToonTwelveKind, { left: number; right: number; y: number }> = {
  say: { left: 24, right: 24, y: 18 },
  search: { left: 58, right: 24, y: 17 },
  text: { left: 24, right: 24, y: 18 },
  note: { left: 20, right: 20, y: 15 },
}

/** Head at the lower left, words at the upper right, name and years at the lower right. */
function cellLayout(
  who: ToonAnimal,
  cell: Box,
  text: string,
  kind: ToonTwelveKind,
  name: Block,
  years: Block
): CellFit | null {
  let best: CellFit | null = null
  const f0 = figure({ who, face: 'calm' }, 0, 0, 1)
  const h0 = headBox(f0)
  const low = name.h + years.h + YEAR_GAP
  const wide = Math.max(name.w, years.w)
  const nameBox: Box = {
    x: right(cell) - wide - 18,
    y: bottom(cell) - low - 14,
    w: wide + 12,
    h: low + 8,
  }
  const pad = CELL_PAD[kind]
  for (const s of [1.08, 1, 0.93, 0.86, 0.8, 0.74, 0.68, 0.62])
    for (const seat of [10, 26, 44, 62])
      for (const shift of [-18, 0, 16]) {
        const f = figure(
          { who, face: 'calm' },
          cell.x + 14 + cheek(who, f0.art) * s + shift,
          bottom(cell) - seat,
          s
        )
        const face = faceOval(f)
        const head = headBox(f)
        const chin = Math.max(0, face.y + face.ry - bottom(cell) + 2) * 2.4
        for (const size of [52, 48, 44, 40, 36, 33])
          for (const lines of breaks('talk', text, 4)) {
            const b = block('talk', lines, size)
            const box: Box = {
              x: 0,
              y: cell.y + 14,
              w: Math.max(84, b.w + pad.left + pad.right),
              h: b.h + 2 * pad.y,
            }
            box.x = right(cell) - 14 - box.w
            if (box.x < cell.x + 10 || bottom(box) > bottom(cell) - 10) continue
            if (boxInOval(box, face, 3)) continue
            if (touches(box, nameBox, 2)) continue
            const cover = Math.max(0, right(head) - box.x) * Math.max(0, bottom(box) - head.y)
            const cut = Math.max(0, cell.y - head.y) * 0.7 + Math.max(0, cell.x - head.x) * 0.2
            const under = boxInOval(nameBox, face, 0) ? 60 : 0
            const price =
              (1.08 - s) * 190 +
              (52 - size) * 2 +
              cover * 0.004 +
              cut +
              chin +
              under +
              Math.max(0, lines.length - 3) * 8
            if (!best || price < best.price) best = { s, x: f.x, y: f.y, text: b, box, price }
          }
      }
  return h0.w > 0 ? best : null
}

/** The words of one animal: a bubble, a search bar, a message, or a black strip that tells about it. */
function cellWords(fit: CellFit, kind: ToonTwelveKind): { ink: string; letters: string } {
  const { box, text } = fit
  if (kind === 'say') {
    const { shapes, text: words } = drawBubbles([{ kind: 'say', block: text, box }], false, 0.85)
    return { ink: shapes, letters: words }
  }
  const pad = CELL_PAD[kind]
  const y = box.y + (box.h - text.h) / 2
  const words = letters(text, box.x + pad.left, y, {
    align: 'left',
    fill: kind === 'note' ? PAPER : INK,
  })
  if (kind === 'note')
    return { ink: fill(roundRect(box.x, box.y, box.w, box.h, 3)), letters: words }
  const round = Math.min(30, box.h / 2)
  if (kind === 'text') {
    // the corner a message is sent from
    const low = bottom(box)
    const tick = `M${box.x + 26} ${low - 16}L${box.x - 6} ${low + 14}L${box.x + 62} ${low - 4}Z`
    return {
      ink:
        shape(tick, WHITE, 6) +
        shape(roundRect(box.x, box.y, box.w, box.h, round), WHITE, 6) +
        fill(`M${box.x + 24} ${low - 20}L${box.x + 8} ${low + 4}L${box.x + 56} ${low - 7}Z`, WHITE),
      letters: words,
    }
  }
  const gy = y + text.size * 0.3
  return {
    ink:
      shape(roundRect(box.x, box.y, box.w, box.h, round), WHITE, 6) +
      oval(box.x + 32, gy, 11, 'none', 6) +
      line(`M${box.x + 40} ${gy + 9}L${box.x + 48} ${gy + 18}`, RED, 8),
    letters: words,
  }
}

/** Six animals on a picture, two in a row: large enough to find the own year on a phone. */
function twelveGrid(s: ToonTwelve, full: Box, part: 0 | 1): Layers {
  const problems: string[] = []
  const kind = s.kind ?? 'say'
  // the title is large once: on the first picture
  const again = part === 1 || s.allTwelve === true
  const title = poster(
    s.hook,
    { x: full.x + 14, y: full.y + 12, w: full.w - 28, h: again ? 92 : 150 },
    { ground: 'sand', turn: again ? -0.6 : -1.2, max: again ? 74 : 132, min: again ? 34 : 60 }
  )
  problems.push(...title.problems.map((p) => `hook: ${p}`))
  const strip = block('talk', ['Korean zodiac: find your birth year'], 33)
  const stripBox: Box = { x: full.x, y: bottom(title.box) + 10, w: full.w, h: strip.h + 22 }
  // the band is only as high as the hook: the rest belongs to the animals
  const top = bottom(stripBox)
  const w = full.w / 2
  const h = (bottom(full) - top) / 3
  let ink = fill(roundRect(full.x, full.y, full.w, full.h, 0), GROUND.sand)
  let words =
    title.svg +
    letters(strip, full.x + full.w / 2, stripBox.y + (stripBox.h - strip.h) / 2 + 2, {
      fill: PAPER,
    })
  const six = TOON_ANIMALS.slice(part * 6, part * 6 + 6)
  six.forEach((who, i) => {
    const cell: Box = { x: full.x + (i % 2) * w, y: top + Math.floor(i / 2) * h, w, h }
    const star = s.star === who
    const ground: ToonGround = star ? 'red' : (i + Math.floor(i / 2)) % 2 ? 'cream' : 'green'
    const line0 = s.lines[who]
    const { text, lost } = cleanText('talk', line0?.text ?? '')
    if (lost.length) problems.push(`${who}: no letter for ${lost.join(' ')}`)
    const name = block('shout', [who.toUpperCase()], NAME_SIZE)
    const years = block('talk', [YEARS[who]], YEAR_SIZE)
    const fit = cellLayout(who, cell, text || '...', kind, name, years)
    if (!fit) problems.push(`${who}: text does not fit: "${text}"`)
    const f = figure(
      { who, face: line0?.face ?? 'calm' },
      fit?.x ?? cell.x + 110,
      fit?.y ?? bottom(cell) - 10,
      fit?.s ?? 0.7
    )
    const id = `cell${i}`
    ink +=
      `<clipPath id="${id}"><path d="${roundRect(cell.x, cell.y, cell.w, cell.h, 0)}"/></clipPath><g clip-path="url(#${id})">` +
      fill(roundRect(cell.x, cell.y, cell.w, cell.h, 0), GROUND[ground]) +
      withWeight(0.85, () => drawBody(f) + drawHead(f, [0, 0])) +
      `</g>`
    if (fit && text) {
      const said = cellWords(fit, kind)
      ink += said.ink
      words += said.letters
    }
    const base = bottom(cell) - 12 - years.h
    words +=
      letters(name, right(cell) - 14, base - YEAR_GAP - name.h, {
        align: 'right',
        fill: INK,
        edge: { color: PAPER, width: 6.5 },
      }) +
      letters(years, right(cell) - 16, base, {
        align: 'right',
        fill: INK,
        edge: { color: PAPER, width: 6 },
      })
  })
  ink += fill(roundRect(stripBox.x, stripBox.y, stripBox.w, stripBox.h, 0))
  let grid = ''
  for (let r = 1; r < 3; r++) grid += `M${full.x} ${top + r * h}H${right(full)}`
  grid += `M${full.x + w} ${top}V${bottom(full)}`
  ink += line(grid, INK, 9)
  return { ink, letters: words, problems, who: [...six] }
}

const STAR_ARMS: Partial<Record<ToonFace, ToonActor['arms']>> = {
  panic: 'hands_up',
  shock: 'hands_up',
  smug: 'crossed',
  deadpan: 'crossed',
  angry: 'crossed',
  happy: 'wave',
  grin: 'wave',
  love: 'wave',
}

function twelveStar(s: ToonTwelve, star: ToonAnimal, full: Box, roll: () => number): Layers {
  const area = safe(full)
  const text = s.starLine ?? s.lines[star].text
  const face = s.starFace ?? s.lines[star].face
  const loud = text === text.toUpperCase() && /[A-Z]{2}/.test(text)
  const name = poster(
    `The ${star}`,
    { x: area.x, y: area.y + 6, w: area.w, h: 190 },
    { ground: 'red', turn: -3, max: 210, min: 80 }
  )
  // everybody looks for the own year first, and in January the own year may still be the one before
  const years = block('shout', [BORN[star]], 46)
  const note = block('talk', YEAR_NOTE, 29)
  const under = bottom(name.box) + 6
  const plate: Box = {
    x: full.x + (full.w - note.w - 44) / 2,
    y: under + years.h + 18,
    w: note.w + 44,
    h: note.h + 26,
  }
  const y = bottom(plate) + 6
  const layers = people2layers(
    {
      ground: 'red',
      place: 'rays',
      actors: [{ who: star, face, arms: STAR_ARMS[face] }],
      lines: [{ who: star, text, ...(loud ? { voice: 'shout' as const } : {}) }],
    },
    { full, area: { x: full.x, y, w: full.w, h: bottom(full) - y }, roll, mood: () => 'calm' },
    { ceiling: y }
  )
  return {
    ...layers,
    ink: layers.ink + fill(roundRect(plate.x, plate.y, plate.w, plate.h, 4)),
    letters:
      name.svg +
      letters(years, full.x + full.w / 2, under, {
        fill: PAPER,
        edge: { color: INK, width: 6 },
      }) +
      letters(note, full.x + full.w / 2, plate.y + 13, { fill: PAPER }) +
      layers.letters,
    problems: [...name.problems, ...layers.problems],
  }
}

/* ------------------------------------------------------------------ pick */

function pickCover(s: ToonPick, full: Box, roll: () => number): Layers {
  const area = safe(full)
  const problems: string[] = []
  const ground: ToonGround = 'red'
  const hook = poster(
    s.hook,
    { x: area.x, y: area.y + 10, w: area.w, h: 330 },
    { ground, turn: -3, max: 250, min: 84 }
  )
  problems.push(...hook.problems.map((p) => `hook: ${p}`))
  const question = poster(
    s.question,
    { x: area.x + 60, y: bottom(hook.box) + 12, w: area.w - 120, h: 74 },
    { ground, turn: -1.5, max: 62, min: 38, plain: PAPER }
  )
  problems.push(...question.problems)
  const count = Math.max(1, s.cards.length)
  const foot = block('shout', ['Swipe for your card'.toUpperCase()], 50)
  const top = bottom(question.box) + 30
  const base = bottom(area) - 74
  const h = Math.min(540, base - 40 - top, (area.w * (count > 2 ? 0.37 : 0.46)) / 0.6)
  const w = h * 0.6
  const down = (base - 40 - top - h) / 2
  // the outer cards are tilted: their corners need air, too
  const step = count === 1 ? 0 : Math.min(w * 1.02, (area.w - w - 64) / (count - 1))
  let ink =
    fill(roundRect(full.x, full.y, full.w, full.h, 0), GROUND[ground]) +
    drawPlace('rays', { ground, focus: [400, top + h * 0.6], roll }).back
  let words = hook.svg + question.svg
  const mid = (count - 1) / 2
  const order = s.cards.map((_, i) => i).sort((a, b) => Math.abs(b - mid) - Math.abs(a - mid))
  for (const i of order) {
    const off = i - mid
    const x = 400 + off * step
    const y = top + down + h / 2 + Math.abs(off) * 20 + 6
    ink += cardAt(BACK, x, y, h, off * 6)
  }
  for (const i of order) {
    const off = i - mid
    const x = 400 + off * (step + 4)
    const y = top + down + h + Math.abs(off) * 14 - 2
    ink += oval(x, y, 46, PAPER, 9)
    const b = block('shout', [String(i + 1)], 64)
    words += letters(b, x - 2, y - b.h / 2, { fill: INK })
  }
  words += letters(foot, 400, bottom(area) - foot.h - 12, {
    fill: PAPER,
    edge: { color: INK, width: 6 },
  })
  return { ink, letters: words, problems, who: [] }
}

const PICK_GROUNDS: readonly ToonGround[] = ['sand', 'green', 'pink', 'cream']

/* ------------------------------------------------------------------ all */

/** Everybody who is in the picture and has not been introduced yet. */
const fresh = (now: readonly ToonActor[], before: readonly ToonActor[]): ReadonlySet<ToonWho> => {
  const known = new Set(before.map((a) => a.who))
  return new Set(now.map((a) => a.who).filter((w) => !known.has(w)))
}
/** The owner of a phone stands in front of it, so that counts as being seen. */
const seenIn = (p: ToonPanel): ToonActor[] =>
  p.scene === 'chat' ? [{ who: p.me, face: 'calm' }] : actorsOf(p)

/** What a picture of a list of twelve shows: all heads (new lists only), six animals, the other six, the star. */
const twelvePart = (s: ToonTwelve, i: number): 'heads' | 0 | 1 | 'star' => {
  const at = s.allTwelve ? i - 1 : i
  return at < 0 ? 'heads' : at < 2 ? (at as 0 | 1) : 'star'
}

/** The line under a picture: our name under the last, and on a list what comes next. */
function footOf(s: ToonScript, i: number, last: boolean): string | null {
  if (last) return SITE
  if (s.format !== 'twelve') return null
  const part = twelvePart(s, i)
  return part === 'heads' ? LINES_BEHIND : part === 0 ? NEXT_SIX : null
}

export function layoutPage(s: ToonScript, index: number): Page {
  const count = pictureCount(s)
  const i = Math.max(0, Math.min(count - 1, Math.floor(index)))
  const last = i === count - 1
  const below = footOf(s, i, last)
  const full = inner(below !== null)
  const roll = dice(`${s.title}|${s.hook}|${i}`)
  const layers = ((): Layers => {
    switch (s.format) {
      case 'strip': {
        const cast = coverCast(s, dice(s.title + s.hook))
        if (i === 0) return hookCover(s.hook, cast, full, roll, fresh(cast.actors, []))
        const before = [...cast.actors, ...s.panels.slice(0, i - 1).flatMap(seenIn)]
        return panelLayers(s.panels[i - 1], {
          full,
          area: full,
          roll,
          mood: moodFrom(s.panels, i - 1),
          names: fresh(seenIn(s.panels[i - 1]), before),
        })
      }
      case 'spot': {
        const p = s.panel
        const title = (at: number) =>
          poster(
            s.hook,
            { x: full.x + 14, y: at, w: full.w - 28, h: p.scene === 'chat' ? 150 : 196 },
            {
              ground: p.scene === 'split' ? p.halves[0].ground : p.ground,
              turn: -2,
              max: 170,
              min: 74,
            }
          )
        let top = title(full.y + 18)
        const y = bottom(top.box) + 2
        let area: Box = { x: full.x, y, w: full.w, h: bottom(full) - y }
        // Who hangs from the upper edge needs the place of the hook: it stands below him. Alone in the picture
        // he is seen from the foot to the hair instead (people.ts), and the hook stays above.
        const people = actorsOf(p)
        if (people.length > 1 && people.some((a) => figure(a, 0, 0, 1).art.hangs)) {
          top = title(bottom(full) - 62 - top.box.h)
          area = { x: full.x, y: full.y, w: full.w, h: top.box.y - 8 - full.y }
        }
        const layers = panelLayers(p, {
          full,
          area,
          roll,
          mood: moodFrom([p], 0),
          names: fresh(seenIn(p), []),
        })
        // above a split the ground of the first half goes on
        const head =
          p.scene === 'split'
            ? fill(roundRect(full.x, full.y, full.w, y - full.y + 2, 0), GROUND[p.halves[0].ground])
            : ''
        return {
          ...layers,
          ink: head + layers.ink,
          letters: top.svg + layers.letters,
          problems: [...top.problems.map((x) => `hook: ${x}`), ...layers.problems],
        }
      }
      case 'twelve': {
        const part = twelvePart(s, i)
        if (part === 'heads') return twelveHeads(s, full)
        if (part === 'star') return twelveStar(s, s.star as ToonAnimal, full, roll)
        return twelveGrid(s, full, part)
      }
      case 'pick': {
        if (i === 0) return pickCover(s, full, roll)
        const c = s.cards[i - 1]
        return cardScene(
          {
            ground: PICK_GROUNDS[(i - 1) % PICK_GROUNDS.length],
            place: 'rays',
            card: c.card,
            reversed: c.reversed,
            actor: c.actor,
            lines: [{ who: c.actor.who, text: c.answer }],
          },
          { full, area: full, roll, mood: () => 'calm' },
          String(i)
        )
      }
    }
  })()
  return finish(layers, full, below)
}
