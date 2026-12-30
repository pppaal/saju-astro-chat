// src/lib/social/toon/stage/pages.ts
//
// The pictures of one post: the cover with the hook, the panels, the grid of twelve, the card choice.
// Everything here is plain and quick; the pixels are made in index.ts.
import { INK, PAPER, RED, WHITE, fill, line, oval, roundRect, withWeight } from '../art/kit'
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
  type ToonSeries,
  type ToonStrip,
  type ToonTwelve,
  type ToonWho,
} from '../types'
import { cheek, drawBody, drawHead, faceOval, figure, headBox } from './actors'
import { drawBubbles } from './bubbles'
import { BACK, cardAt } from './cards'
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
const FOOT = 48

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
      return s.star ? 2 : 1
    case 'pick':
      return 1 + s.cards.length
  }
}

/** The line at the bottom of the last picture. The 2027 page is over when the new animal year is a day old. */
export function siteLine(series: ToonSeries, now: Date): string {
  if (series === 'tarot') return 'destinypal.com/tarot/daily'
  if (series === 'sky') return 'destinypal.com/compatibility/free'
  return now.getTime() < Date.UTC(2027, 1, 7, 12)
    ? 'destinypal.com/2027'
    : 'destinypal.com/calendar'
}

/* ------------------------------------------------------------------ frame */

const inner = (last: boolean): Box => ({
  x: EDGE,
  y: EDGE,
  w: FIELD.w - 2 * EDGE,
  h: FIELD.h - EDGE - (last ? FOOT : EDGE),
})

/** Paper around the panel, the thick black frame, and on the last picture the address. */
function finish(layers: Layers, box: Box, site: string | null): Page {
  const mask = fill(
    `M-20 -20H820V1020H-20ZM${box.x} ${box.y}V${bottom(box)}H${right(box)}V${box.y}Z`,
    WHITE
  )
  const frame = `<path d="${roundRect(box.x, box.y, box.w, box.h, 5)}" fill="none" stroke="${INK}" stroke-width="${FRAME}" stroke-linejoin="round"/>`
  const foot = site ? letters(block('talk', [site], 27), FIELD.w / 2, bottom(box) + 17) : ''
  const defs = [...new Set(layers.who)]
    .map((w) => figure({ who: w, face: 'calm' }, 0, 0, 1).art.defs ?? '')
    .join('')
  return {
    drawn: (defs ? `<defs>${defs}</defs>` : '') + layers.ink + mask + frame,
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

const COVER_GROUNDS: Record<ToonSeries, readonly ToonGround[]> = {
  tarot: ['night', 'red', 'pink', 'sand'],
  animals: ['red', 'sand', 'green', 'pink'],
  sky: ['night', 'red', 'sand', 'pink'],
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

/** Who stands on the cover: the one or two people of the story, each with the strongest face they make. */
function coverCast(s: ToonStrip, roll: () => number): CoverCast {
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
  const next = s.panels[0]?.ground
  const grounds = COVER_GROUNDS[s.series].filter((g) => g !== next)
  return {
    actors: cast,
    ground: groundFor(grounds[Math.floor(roll() * grounds.length)] ?? 'red', cast),
  }
}

function hookCover(hook: string, cast: CoverCast, full: Box, roll: () => number): Layers {
  const area = safe(full)
  const words = cleanText('shout', hook).text.length
  const top = poster(
    hook,
    { x: area.x, y: area.y + 8, w: area.w, h: words > 22 ? 400 : words > 12 ? 360 : 330 },
    { ground: cast.ground, turn: -3, max: 270, min: 84 }
  )
  const y = bottom(top.box) + 4
  const rest: Box = { x: full.x, y: y - 13, w: full.w, h: bottom(full) - y + 13 }
  const input: PanelInput = { full, area: rest, roll, mood: () => 'calm' }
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

/** Birth years of every animal, `rats` being years of the Rat. */
const born = (rats: readonly number[]) =>
  Object.fromEntries(
    TOON_ANIMALS.map((who, i) => [who, rats.map((year) => year + i).join('  ')])
  ) as Record<ToonAnimal, string>
/** Two years in the small pictures, so that a stranger finds the own one; four beside the star. */
export const YEARS = born([1984, 1996])
export const BORN = born([1960, 1972, 1984, 1996])
const YEAR_NOTE = 'Born in January or early February? Look one animal back.'
const YEAR_SIZE = 21
const YEAR_GAP = 7

interface CellFit {
  s: number
  x: number
  y: number
  text: Block
  box: Box
  price: number
}

/** Head at the lower left, words at the upper right, name at the lower right. */
function cellLayout(
  who: ToonAnimal,
  cell: Box,
  text: string,
  name: Block,
  years: Block
): CellFit | null {
  let best: CellFit | null = null
  const f0 = figure({ who, face: 'calm' }, 0, 0, 1)
  const h0 = headBox(f0)
  const low = name.h + years.h + YEAR_GAP
  const nameBox: Box = {
    x: right(cell) - Math.max(name.w, years.w) - 16,
    y: bottom(cell) - low - 12,
    w: Math.max(name.w, years.w) + 10,
    h: low + 6,
  }
  for (const s of [0.86, 0.8, 0.74, 0.68, 0.62, 0.56, 0.5])
    for (const seat of [8, 20, 34])
      for (const shift of [-14, 0, 12]) {
        const f = figure(
          { who, face: 'calm' },
          cell.x + 10 + cheek(who, f0.art) * s + shift,
          bottom(cell) - seat,
          s
        )
        const face = faceOval(f)
        const head = headBox(f)
        const chin = Math.max(0, face.y + face.ry - bottom(cell) + 2) * 2.4
        for (const size of [36, 34, 32, 30])
          for (const lines of breaks('talk', text, 4)) {
            const b = block('talk', lines, size)
            const box: Box = { x: 0, y: cell.y + 10, w: Math.max(58, b.w + 34), h: b.h + 24 }
            box.x = right(cell) - 10 - box.w
            if (box.x < cell.x + 8 || bottom(box) > bottom(cell) - 8) continue
            if (boxInOval(box, face, 2)) continue
            if (touches(box, nameBox, 1)) continue
            const cover = Math.max(0, right(head) - box.x) * Math.max(0, bottom(box) - head.y)
            const cut = Math.max(0, cell.y - head.y) * 0.4 + Math.max(0, cell.x - head.x) * 0.12
            const under = boxInOval(nameBox, face, 0) ? 24 : 0
            const price =
              (0.86 - s) * 230 +
              (36 - size) * 2.2 +
              cover * 0.003 +
              cut +
              chin +
              under +
              Math.max(0, lines.length - 3) * 6
            if (!best || price < best.price) best = { s, x: f.x, y: f.y, text: b, box, price }
          }
      }
  return best
}

function twelveGrid(s: ToonTwelve, full: Box): Layers {
  const problems: string[] = []
  const title = poster(
    s.hook,
    { x: full.x + 14, y: full.y + 14, w: full.w - 28, h: 158 },
    { ground: 'sand', turn: -1.2, max: 132, min: 60 }
  )
  problems.push(...title.problems.map((p) => `hook: ${p}`))
  // the band is only as high as the hook: the rest belongs to the twelve
  const top = full.y + Math.min(184, title.box.h + 34)
  const w = full.w / 3
  const h = (bottom(full) - top) / 4
  let ink = fill(roundRect(full.x, full.y, full.w, full.h, 0), GROUND.sand)
  let words = title.svg
  TOON_ANIMALS.forEach((who, i) => {
    const cell: Box = { x: full.x + (i % 3) * w, y: top + Math.floor(i / 3) * h, w, h }
    const star = s.star === who
    const ground: ToonGround = star ? 'red' : (i + Math.floor(i / 3)) % 2 ? 'cream' : 'green'
    const line0 = s.lines[who]
    const { text, lost } = cleanText('talk', line0?.text ?? '')
    if (lost.length) problems.push(`${who}: no letter for ${lost.join(' ')}`)
    const name = block('shout', [who.toUpperCase()], 34)
    const years = block('talk', [YEARS[who]], YEAR_SIZE)
    const fit = cellLayout(who, cell, text || '...', name, years)
    if (!fit) problems.push(`${who}: text does not fit: "${text}"`)
    const f = figure(
      { who, face: line0?.face ?? 'calm' },
      fit?.x ?? cell.x + 84,
      fit?.y ?? bottom(cell) - 10,
      fit?.s ?? 0.5
    )
    const id = `cell${i}`
    ink +=
      `<clipPath id="${id}"><path d="${roundRect(cell.x, cell.y, cell.w, cell.h, 0)}"/></clipPath><g clip-path="url(#${id})">` +
      fill(roundRect(cell.x, cell.y, cell.w, cell.h, 0), GROUND[ground]) +
      withWeight(0.72, () => drawBody(f) + drawHead(f, [0, 0])) +
      `</g>`
    if (fit && text) {
      const bubbles = drawBubbles([{ kind: 'say', block: fit.text, box: fit.box }], false, 0.75)
      ink += bubbles.shapes
      words += bubbles.text
    }
    const base = bottom(cell) - 10 - years.h
    words +=
      letters(name, right(cell) - 12, base - YEAR_GAP - name.h, {
        align: 'right',
        fill: INK,
        edge: { color: PAPER, width: 5.5 },
      }) +
      letters(years, right(cell) - 14, base, {
        align: 'right',
        fill: INK,
        edge: { color: PAPER, width: 5 },
      })
  })
  let grid = `M${full.x} ${top}H${right(full)}`
  for (let r = 1; r < 4; r++) grid += `M${full.x} ${top + r * h}H${right(full)}`
  for (let c = 1; c < 3; c++) grid += `M${full.x + c * w} ${top}V${bottom(full)}`
  ink += line(grid, INK, 9)
  return { ink, letters: words, problems, who: [...TOON_ANIMALS] }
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
  const note = block('talk', [YEAR_NOTE], 25)
  const under = bottom(name.box) + 6
  const y = under + years.h + 12 + note.h + 14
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
    letters:
      name.svg +
      letters(years, full.x + full.w / 2, under, {
        fill: PAPER,
        edge: { color: INK, width: 6 },
      }) +
      letters(note, full.x + full.w / 2, under + years.h + 12, {
        fill: PAPER,
        edge: { color: INK, width: 5 },
      }) +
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
    { x: area.x, y: area.y + 10, w: area.w, h: 250 },
    { ground, turn: -3, max: 250, min: 84 }
  )
  problems.push(...hook.problems.map((p) => `hook: ${p}`))
  const question = poster(
    s.question,
    { x: area.x + 10, y: bottom(hook.box) + 16, w: area.w - 20, h: 130 },
    { ground, turn: -1.5, max: 84, min: 48, plain: PAPER }
  )
  problems.push(...question.problems)
  const count = Math.max(1, s.cards.length)
  const foot = block('shout', ['Swipe for your card'.toUpperCase()], 50)
  const top = bottom(question.box) + 30
  const base = bottom(area) - 74
  const h = Math.min(540, base - 40 - top, (area.w * (count > 2 ? 0.41 : 0.46)) / 0.6)
  const w = h * 0.6
  const down = (base - 40 - top - h) / 2
  const step = count === 1 ? 0 : Math.min(w * 1.02, (area.w - w - 4) / (count - 1))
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
    const x = 400 + off * (step + 8)
    const y = top + down + h + Math.abs(off) * 14 - 2
    ink += oval(x, y, 46, PAPER, 9)
    const b = block('shout', [String(i + 1)], 64)
    words += letters(b, x - 2, y - b.h / 2, { fill: i === Math.round(mid) ? RED : INK })
  }
  words += letters(foot, 400, bottom(area) - foot.h - 12, {
    fill: PAPER,
    edge: { color: INK, width: 6 },
  })
  return { ink, letters: words, problems, who: [] }
}

const PICK_GROUNDS: readonly ToonGround[] = ['sand', 'green', 'pink', 'cream']

/* ------------------------------------------------------------------ all */

export interface PageOptions {
  now: Date
}

export function layoutPage(s: ToonScript, index: number, options: PageOptions): Page {
  const count = pictureCount(s)
  const i = Math.max(0, Math.min(count - 1, Math.floor(index)))
  const last = i === count - 1
  const full = inner(last)
  const roll = dice(`${s.title}|${s.hook}|${i}`)
  const site = last ? siteLine(s.series, options.now) : null
  const layers = ((): Layers => {
    switch (s.format) {
      case 'strip': {
        if (i === 0) return hookCover(s.hook, coverCast(s, dice(s.title + s.hook)), full, roll)
        return panelLayers(s.panels[i - 1], {
          full,
          area: full,
          roll,
          mood: moodFrom(s.panels, i - 1),
        })
      }
      case 'spot': {
        const p = s.panel
        const top = poster(
          s.hook,
          { x: full.x + 14, y: full.y + 18, w: full.w - 28, h: p.scene === 'chat' ? 150 : 196 },
          {
            ground: p.scene === 'split' ? p.halves[0].ground : p.ground,
            turn: -2,
            max: 170,
            min: 74,
          }
        )
        const y = bottom(top.box) + 2
        const layers = panelLayers(p, {
          full,
          area: { x: full.x, y, w: full.w, h: bottom(full) - y },
          roll,
          mood: moodFrom([p], 0),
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
      case 'twelve':
        return i === 0 ? twelveGrid(s, full) : twelveStar(s, s.star as ToonAnimal, full, roll)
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
  return finish(layers, full, site)
}
