/** What each one gives the other: one scene per direction, from the rarest fact that says so. */
import { givesOf, type Give } from '../facts/gives'
import { ANIMAL_NAME, ELEMENT_NAME, PICTURE_NAME, type SajuElement } from '../facts/letters'
import type { RareFact } from '../facts/rare'
import type { Planet, SkyElement } from '../facts/sky'
import { bi, fill, withArticle, type Holes, type Row } from '../text/fill'
import {
  GIVE_BY_LACK,
  GIVE_BY_MEETING,
  GIVE_HELPER,
  GIVE_HELPFUL,
  GIVE_SAME_BACK,
  GIVE_SEAT,
  type GiveScene,
} from '../text/gives'
import { DAY_KIND, GIVE_BY_DAY, GIVE_BY_DAY_BESIDE, type DayKind } from '../text/giveDays'
import { PICTURE_THING } from '../text/pictures'
import { WHY_GIVES, WHY_MEETING } from '../text/why'
import { PLANET_GLOSS, PLANET_NAME, SKY_ELEMENT } from '../text/words'
import type { Line, Who, Why } from '../types'
import { actorOfFact, againstOthers, fitsDecides } from './acts'
import { hold, otherOf, versionFor, type Couple } from './couple'
import type { Opening } from './lead'
import { reason } from './reason'

export interface Gives {
  lines: [Line, Line]
  /** Everybody whom the opening or these scenes show acting while the other one hesitates. */
  actors: Who[]
  /** Everybody whose birth day is called brave, or good at starting things. */
  starters: Who[]
}

const EXACT = 0.5
const STARTING: ReadonlySet<DayKind> = new Set(['starts', 'brave'])

const ELEMENT_OF_LACK: Readonly<Record<string, SajuElement>> = {
  wood: '목',
  fire: '화',
  earth: '토',
  metal: '금',
  water: '수',
}

const COUNT: Readonly<Record<number, Row>> = {
  3: ['three', '3'],
  4: ['four', '4'],
  5: ['five', '5'],
  6: ['six', '6'],
  7: ['seven', '7'],
  8: ['eight', '8'],
}

/** The opening already said this, so it is no news as a gift. */
function wasSaid(give: Give, giver: Who, facts: RareFact[]): boolean {
  return facts.some(({ id, a }) => {
    if (id === 'helper-each') return give.kind === 'helper'
    if (id === 'in-each-seat') return give.kind === 'seat'
    if (id === 'most-helpful-each' || id === 'helpful-day-each') return give.kind === 'helpful'
    if (id === 'missing-each') return give.kind === 'lack' && give.from === 'saju'
    if (id === 'missing-sky-each') return give.kind === 'lack' && give.from === 'sky'
    if (give.kind !== 'meeting') return false
    if (id === 'sun-moon-signs') return give.pair === 'Sun>Moon'
    if (id === 'moon-venus-signs') return give.pair === 'Venus>Moon'
    const [mine, theirs] = give.pair.split('>')
    const [x, y] = id.split('.')[0].split('-')
    return giver === a ? mine === x && theirs === y : mine === y && theirs === x
  })
}

function scenesOf(give: Give): readonly GiveScene[] {
  switch (give.kind) {
    case 'meeting':
      return GIVE_BY_MEETING[give.pair]
    case 'lack':
      return GIVE_BY_LACK[give.what]
    case 'helper':
      return GIVE_HELPER
    case 'seat':
      return GIVE_SEAT
    case 'helpful':
      return GIVE_HELPFUL
    case 'day': {
      const [, line] = GIVE_BY_DAY[give.day]
      const beside = GIVE_BY_DAY_BESIDE[give.day]
      return beside ? [{ acts: 'A', line }, { line: beside }] : [{ line }]
    }
  }
}

function whyGives(couple: Couple, give: Give, giver: Who): Why {
  const names = hold(couple, { A: giver, B: otherOf(giver) })
  const me = couple.people[giver]
  switch (give.kind) {
    case 'meeting': {
      const [x, y] = give.pair.split('>') as [Planet, Planet]
      const gloss = (planet: Planet): Row =>
        planet === 'Sun'
          ? ['', '']
          : PLANET_GLOSS[planet === 'Venus' && couple.form === 'friends' ? 'liking' : planet]
      const [[xEn, xKo], [yEn, yKo]] = [gloss(x), gloss(y)]
      const holes: Holes = {
        ...names,
        X: bi(PLANET_NAME[x]),
        Y: bi(PLANET_NAME[y]),
        x: { en: xEn && `, ${xEn},`, ko: xKo && `(${xKo})` },
        y: { en: yEn && `, ${yEn}`, ko: yKo && `(${yKo})` },
      }
      const exact = give.off <= EXACT ? (`${give.angle}Exact` as const) : give.angle
      return reason(WHY_MEETING[exact], holes, 'sky')
    }
    case 'lack': {
      const C = bi(COUNT[give.count])
      if (give.from === 'saju') {
        const E = ELEMENT_NAME[ELEMENT_OF_LACK[give.what]]
        return reason(WHY_GIVES.lackSaju, { ...names, C, E }, 'saju')
      }
      const { name, gloss } = SKY_ELEMENT[give.what as SkyElement]
      return reason(WHY_GIVES.lackSky, { ...names, C, E: bi(name), g: bi(gloss) }, 'sky')
    }
    case 'helper':
      return reason(WHY_GIVES.helper, { ...names, X: ANIMAL_NAME[me.animal] }, 'saju')
    case 'seat': {
      const row = couple.names[giver] ? WHY_GIVES.seat : WHY_GIVES.seatUnnamed
      const P = bi(PICTURE_THING[me.picture])
      return reason(row, { ...names, P, Q: PICTURE_NAME[me.picture] }, 'saju')
    }
    case 'helpful':
      return reason(WHY_GIVES.helpful, { ...names, E: ELEMENT_NAME[give.element] }, 'saju')
    case 'day': {
      const [kind] = GIVE_BY_DAY[give.day]
      const { en, ko } = ANIMAL_NAME[me.animal]
      const holes = { P: bi(PICTURE_THING[me.picture]), X: withArticle({ en, ko }) }
      return reason(WHY_GIVES.day, { ...names, ...holes, k: bi(DAY_KIND[kind]) }, 'saju')
    }
  }
}

const nameOf = (give: Give) => {
  if (give.kind === 'meeting') return give.pair
  if (give.kind === 'lack') return `lack-${give.what}`
  return give.kind === 'day' ? give.day : give.kind
}

export function writeGives(couple: Couple, opening: Opening): Gives {
  const taken = new Set<GiveScene>()
  const actors = opening.facts.map(actorOfFact).filter((who) => who !== null)
  const starters: Who[] = []

  const giveOf = (giver: Who): Line => {
    const candidates = givesOf(couple.people[giver], couple.people[otherOf(giver)])
    for (const give of candidates) {
      if (wasSaid(give, giver, opening.facts)) continue
      /** "The person closest to you" is a sentence about grown-ups. */
      if (couple.voice === 'young' && give.kind === 'seat') continue
      const scenes = scenesOf(give)
      for (let step = 0; step < scenes.length; step += 1) {
        /** A day has its own order: the second scene is only for when the first one doesn't fit. */
        const index = give.kind === 'day' ? step : (couple.turn + step) % scenes.length
        const scene = scenes[index]
        const actor = scene.acts ? (scene.acts === 'A' ? giver : otherOf(giver)) : null
        if (taken.has(scene) || !fitsDecides(couple, actor) || againstOthers(actors, actor))
          continue
        taken.add(scene)
        if (actor !== null) actors.push(actor)
        if (give.kind === 'day' && STARTING.has(GIVE_BY_DAY[give.day][0])) starters.push(giver)
        const { line: any, married, friends, young } = scene
        const row = versionFor(couple.voice, { any, married, friends, young })
        return {
          id: `gives.${nameOf(give)}.${index}`,
          text: fill(row, hold(couple, { A: giver, B: otherOf(giver) })),
          why: whyGives(couple, give, giver),
        }
      }
    }
    throw new Error('couple report: every birth day has something to give')
  }

  const first = giveOf(0)
  const [a, b] = couple.people
  const sameDay = a.day.stem === b.day.stem && a.day.branch === b.day.branch
  const second = giveOf(1)
  const day = nameOf({ kind: 'day', day: a.day.stem + a.day.branch })
  if (sameDay && first.id.includes(day) && second.id.includes(day)) {
    return {
      lines: [
        first,
        {
          id: 'gives.same-back',
          text: fill(GIVE_SAME_BACK, hold(couple, { A: 1, B: 0 })),
          why: reason(WHY_GIVES.sameDay, {}, 'saju'),
        },
      ],
      actors,
      starters,
    }
  }
  return { lines: [first, second], actors, starters }
}
