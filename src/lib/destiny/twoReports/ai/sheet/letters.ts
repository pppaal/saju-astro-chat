/**
 * The saju side of the sheet: what the letters of a year, a month or a day do to the letters of the birth
 * chart, each as one line. A line always names the two letters it speaks of. An upper letter that pairs with
 * another one says nothing about the two animals, and the other way round.
 */
import { calculateSajuData } from '@/lib/saju/saju'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import {
  BRANCH_CLASH,
  BREAK_PAIRS,
  halfHarmonyOf,
  HARM_PAIRS,
  PUNISHMENT_PAIR,
  PUNISHMENT_TRIOS,
  RESENTMENT_PAIRS,
  SIX_HARMONY,
  STEM_CLASH,
  STEM_COMBINE,
  THREE_HARMONY,
  type Pair,
} from '@/lib/saju/relationTables'
import { periodRelations } from '@/lib/destiny/periodFacts'
import type { Bi } from '../../types'
import type { ReportContext } from '../../facts/context'
import { GROUP_OF, roleOf, type LinkArea, type RoleGroup, type RoleId } from '../../facts/months'
import { ANIMAL, b, ELEMENT, josa, STEM, STEM_ELEMENT, type ElementId } from '../../words'
import { row, type Pen } from './pen'
import { AREA, GROUP_MEANS, ROLE_MEANS } from './words'

/** pair: one of the old pairs. three: two of the same three. */
export type TouchHow = 'pair' | 'three' | 'clash' | 'rub'

export interface Touch {
  area: LinkArea
  how: TouchHow
  /** Between the upper letters. Else between the animals. */
  upper: boolean
  /** The letter of the year, month or day, and the one of the birth chart. */
  theirs: string
  yours: string
}

const HOW_OF: Readonly<Record<string, TouchHow>> = {
  천간합: 'pair',
  지지육합: 'pair',
  반합: 'three',
  지지삼합: 'three',
  천간충: 'clash',
  지지충: 'clash',
  지지형: 'rub',
  지지해: 'rub',
  지지파: 'rub',
  원진: 'rub',
}
export const HOW_WORDS: Readonly<Record<TouchHow, Bi>> = {
  pair: b('pairs with', '옛날부터 정해진 짝'),
  three: b('gets along with', '사이가 좋음'),
  clash: b('stands opposite', '서로 정반대'),
  rub: b('rubs against', '서로 걸리적거림'),
}
export const HOW_MEANS: Readonly<Record<TouchHow, Bi>> = {
  pair: b('comes together easily', '쉽게 맞아떨어짐'),
  three: b('help from that side', '그쪽에서 도움'),
  clash: b('sudden change, quick arguments', '갑작스러운 변화, 빠른 말다툼'),
  rub: b('small misunderstandings, extra steps', '작은 오해, 품이 더 드는 일'),
}

const HOW_WEIGHT: Readonly<Record<TouchHow, number>> = { clash: 3, pair: 2.5, three: 2, rub: 1 }
const AREA_WEIGHT: Readonly<Record<LinkArea, number>> = {
  day: 1.5,
  month: 1.3,
  self: 1.2,
  year: 1,
  time: 0.8,
}
export const weightOf = (t: Touch): number => HOW_WEIGHT[t.how] * AREA_WEIGHT[t.area]

export const BRANCH_ELEMENT: Readonly<Record<string, ElementId>> = Object.fromEntries(
  Object.entries(BRANCH_MAIN_QI).map(([branch, stem]) => [branch, STEM_ELEMENT[stem]])
)
const CONTROLS: Readonly<Record<ElementId, ElementId>> = {
  wood: 'earth',
  fire: 'metal',
  earth: 'water',
  metal: 'wood',
  water: 'fire',
}
const ELEMENT_KO: Readonly<Record<string, ElementId>> = {
  목: 'wood',
  화: 'fire',
  토: 'earth',
  금: 'metal',
  수: 'water',
}
export const ELEMENTS = Object.keys(CONTROLS) as ElementId[]

const inPairs = (pairs: readonly Pair[], x: string, y: string) =>
  pairs.some(([p, q]) => (p === x && q === y) || (p === y && q === x))
const RUBS: readonly Pair[] = [...BREAK_PAIRS, ...HARM_PAIRS, ...RESENTMENT_PAIRS, PUNISHMENT_PAIR]

/** How two single letters stand to each other, both upper or both lower. */
export function between(x: string, y: string): TouchHow | null {
  if (x in STEM) {
    if (STEM_COMBINE.some(({ pair }) => inPairs([pair], x, y))) return 'pair'
    return inPairs(STEM_CLASH, x, y) ? 'clash' : null
  }
  if (SIX_HARMONY.some(({ pair }) => inPairs([pair], x, y))) return 'pair'
  if (inPairs(BRANCH_CLASH, x, y)) return 'clash'
  if (x === y) return null
  if (halfHarmonyOf(x, y)) return 'three'
  const punished = PUNISHMENT_TRIOS.some((trio) => trio.includes(x) && trio.includes(y))
  return punished || inPairs(RUBS, x, y) ? 'rub' : null
}

/** Minutes around the birth in which the hour animal may still be the neighbour. */
const EDGE_MINUTES = 15

const hourPillarAt = (c: ReportContext, minutes: number): string => {
  const { birthDate, luckConvention, birthTz, location } = c.facts.meta
  const at = Math.max(0, Math.min(24 * 60 - 1, minutes))
  const time = `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
  const { timePillar } = calculateSajuData(
    birthDate,
    time,
    luckConvention,
    'solar',
    birthTz,
    undefined,
    location?.longitude,
    new Date(`${c.today}T12:00:00Z`),
    { timeUnknown: false }
  )
  return timePillar.heavenlyStem.name + timePillar.earthlyBranch.name
}

/** The hour of birth lies so close to a change that its two letters are not certain. */
function hourOnEdge(c: ReportContext): boolean {
  const { birthTime } = c.facts.meta
  if (!birthTime) return false
  const born = Number(birthTime.slice(0, 2)) * 60 + Number(birthTime.slice(3, 5))
  const own = hourPillarAt(c, born)
  return [-EDGE_MINUTES, EDGE_MINUTES].some((d) => hourPillarAt(c, born + d) !== own)
}

export interface LetterPillar {
  id: 'year' | 'month' | 'day' | 'time'
  stem: string
  branch: string
}

export interface Trio {
  text: string
  members: string
}

export interface Letters {
  /** The pillars that are certain, the hour only when it is. */
  pillars: LetterPillar[]
  /** The birth time is known, but its letters are not certain. */
  onEdge: boolean
  dayStem: string
  dayBranch: string
  moneyElement: ElementId
  role: (stem: string) => RoleId
  /** Role of a lower letter by its main stem. */
  lowerRole: (branch: string) => RoleId
  groupOfElement: (e: ElementId) => RoleGroup
  /** Of an upper or a lower letter. */
  elementOf: (letter: string) => ElementId
  /** All touches of a pair of letters, each place of the chart once for each way. */
  touches: (stem: string, branch: string) => Touch[]
  /** The strongest as lines: two letters that touch two places give one line. */
  lines: (touches: readonly Touch[], max?: number) => string[]
  /** "upper letter: ...; lower letter: ..." */
  means: (stem: string, branch: string) => string
  /** Three animals of one group, when `branch` and the birth chart fill it, with the help of `more`. */
  trio: (branch: string, more?: readonly string[]) => Trio | null
}

export function lettersOf(c: ReportContext, hour: boolean, { t, l }: Pen): Letters {
  const { natal } = c
  const { dayStem, dayBranch } = natal
  const onEdge = hour && hourOnEdge(c)
  const sure = hour && !onEdge
  const pillars = (['year', 'month', 'day', 'time'] as const).flatMap((id): LetterPillar[] => {
    const p = natal.pillars[id]
    return p && (id !== 'time' || sure) ? [{ id, ...p }] : []
  })
  const own = new Set(pillars.map((p) => p.branch))
  const role = (stem: string) => roleOf(dayStem, stem)
  const lowerRole = (branch: string) => role(BRANCH_MAIN_QI[branch])
  const stemOfElement = (e: ElementId) =>
    Object.keys(STEM_ELEMENT).find((s) => STEM_ELEMENT[s] === e) as string
  const groupOfElement = (e: ElementId) => GROUP_OF[role(stemOfElement(e))]

  const touches = (stem: string, branch: string): Touch[] => {
    const seen = new Set<string>()
    const out: Touch[] = []
    for (const r of periodRelations(natal, stem, branch)) {
      const how = HOW_OF[r.kind]
      if (!how || (r.natalPillar === 'time' && !sure)) continue
      const upper = r.kind.startsWith('천간')
      const area: LinkArea = upper && r.natalPillar === 'day' ? 'self' : r.natalPillar
      const key = `${area}|${how}|${upper}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ area, how, upper, theirs: r.luckChar, yours: r.natalChar })
    }
    return out
  }

  const places = (areas: readonly LinkArea[]) =>
    l(
      `your letter for ${areas.map((a) => AREA[a].en).join(' and for ')}`,
      `${areas.map((a) => AREA[a].ko).join(', ')} 자리`
    )
  const name = (letter: string, upper: boolean) => t(upper ? STEM[letter] : ANIMAL[letter])
  const line = (x: Touch, areas: readonly LinkArea[]) => {
    const [theirs, yours] = [name(x.theirs, x.upper), name(x.yours, x.upper)]
    if (x.theirs === x.yours)
      return l(
        `a second ${theirs} beside your own (${places(areas)}) = ${HOW_MEANS.rub.en}`,
        `${josa(theirs, '이')} 내 ${yours}(${places(areas)})과 겹침 = ${HOW_MEANS.rub.ko}`
      )
    return l(
      `${theirs} ${HOW_WORDS[x.how].en} ${yours}, ${places(areas)} = ${HOW_MEANS[x.how].en}`,
      `${josa(theirs, '과')} ${yours}(${places(areas)}): ${HOW_WORDS[x.how].ko} = ${HOW_MEANS[x.how].ko}`
    )
  }
  /** Two animals can be an old pair and still rub: said in one breath, or the sheet speaks against itself. */
  const both = (x: Touch, areas: readonly LinkArea[]) => {
    const [theirs, yours] = [name(x.theirs, x.upper), name(x.yours, x.upper)]
    return l(
      `${theirs} ${HOW_WORDS[x.how].en} ${yours}, ${places(areas)}, and also rubs against it = ${HOW_MEANS[x.how].en}, with small misunderstandings on the way`,
      `${josa(theirs, '과')} ${yours}(${places(areas)}): ${HOW_WORDS[x.how].ko}이면서 서로 걸리적거림 = ${HOW_MEANS[x.how].ko}, 가는 길에 작은 오해`
    )
  }
  const lines = (all: readonly Touch[], max = 9) => {
    const joined: Array<{ touch: Touch; areas: LinkArea[]; rubs?: boolean }> = []
    for (const x of [...all].sort((p, q) => weightOf(q) - weightOf(p))) {
      const same = joined.find(
        ({ touch: y }) =>
          y.how === x.how && y.upper === x.upper && y.theirs === x.theirs && y.yours === x.yours
      )
      const easy = joined.find(
        ({ touch: y }) =>
          x.how === 'rub' &&
          (y.how === 'pair' || y.how === 'three') &&
          y.upper === x.upper &&
          y.theirs === x.theirs &&
          y.yours === x.yours
      )
      if (easy) easy.rubs = true
      else if (same) same.areas.push(x.area)
      else joined.push({ touch: x, areas: [x.area] })
    }
    return joined
      .slice(0, max)
      .map(({ touch, areas, rubs }) => (rubs ? both(touch, areas) : line(touch, areas)))
  }

  const means = (stem: string, branch: string) => {
    const [upper, lower] = [t(ROLE_MEANS[role(stem)]), t(ROLE_MEANS[lowerRole(branch)])]
    return upper === lower
      ? l(`both letters: ${upper}`, `두 글자 모두: ${upper}`)
      : l(`upper letter: ${upper}; lower letter: ${lower}`, `윗글자: ${upper}; 아랫글자: ${lower}`)
  }

  const trio = (branch: string, more: readonly string[] = []): Trio | null => {
    const found = THREE_HARMONY.find(
      ({ members }) =>
        members.includes(branch) &&
        members.every((m) => m === branch || own.has(m) || more.includes(m)) &&
        members.some((m) => m !== branch && own.has(m))
    )
    if (!found) return null
    const element = ELEMENT_KO[found.element]
    const animals = row(
      found.members.map((m) => t(ANIMAL[m])),
      ', '
    )
    const group = t(GROUP_MEANS[groupOfElement(element)])
    return {
      members: found.members.join(''),
      text: l(
        `${animals} are then all there, the full group of three = much ${ELEMENT[element].en} = ${group}`,
        `${animals} 셋이 다 모임 = ${josa(ELEMENT[element].ko, '이')} 많아짐 = ${group}`
      ),
    }
  }

  return {
    pillars,
    onEdge,
    dayStem,
    dayBranch,
    moneyElement: CONTROLS[STEM_ELEMENT[dayStem]],
    role,
    lowerRole,
    groupOfElement,
    elementOf: (letter) => STEM_ELEMENT[letter] ?? BRANCH_ELEMENT[letter],
    touches,
    lines,
    means,
    trio,
  }
}
