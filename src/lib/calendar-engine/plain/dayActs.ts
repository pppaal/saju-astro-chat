/**
 * One thing to do and one to leave, each with its own true "because" (calendar words).
 *
 * The element of a day says how good it is, its animal says which part of life it touches: birth year =
 * family, birth month = work, birth day = close people, birth hour = own projects. This module only reads
 * the finished day (mark, evidence, dayFacts) and the birth pillars. It decides nothing about marks.
 *
 * Rules:
 *  1. good and best days lead with "do", take-it-easy days with "leave", days without a mark with the
 *     bigger reason.
 *  2. The reason is the biggest animal or helper reason on that side, else what the day's element means
 *     for this birthday.
 *  3. The two rows never share a part of life. No second true reason: one row.
 *  4. Weekends, public holidays, Dec 24, Dec 31 and the day after Thanksgiving read the "free" lines.
 *  5. The one best day has its own lines.
 *  6. The birth pillars choose where a list starts, so one birthday always reads the same.
 *  7. `mark`: why the day has its mark. null on days without a mark, and when the lead already says it.
 *     No everyday reason on the mark's side: the engine's own short reason, or nothing.
 *  8. Birth time unknown: only what holds for every hour of that date. A pillar that can change gives no
 *     sign, a birth element or helper animals that can change give no sentence, an unsure balance gives
 *     no sentence about helping elements. A day left without a sure reason has no rows at all, and the
 *     page shows the older text.
 *  9. Under 19: school instead of work, and no line meant for grown-ups.
 *
 * Pure: no clock, no locale switch, same input, same text.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { FiveElement } from '@/lib/saju/types'
import type { LuckRelationKind } from '@/lib/saju/currentUnse'
import { BRANCHES, BRANCH_ELEMENT_KO, CHEONEUL_GWIIN_MAP, STEMS } from '@/lib/saju/constants'
import type { DayFacts } from '../dayFacts'
import { isMinorAge } from '../minorSafe'
import { ANIMAL, ELEMENT_WORD, STEM_ELEMENT, josa, pillarWords } from './dayCrossWords'
import { MARKER, STAGE } from './dayEvidenceWords'
import {
  BEST_LINES,
  DO_LINES,
  LEAVE_LINES,
  type ActPart,
  type ActRow,
  type ActTopic,
} from './dayActWords'
import { holidaysInMonth, nthWeekday } from './publicHolidays'
import type { DayAct, DayActs, DayKind, MonthKey, PlainEvidence, SignRow } from './plainTypes'

type Side = 'do' | 'leave'
type Sign = 'year' | 'month' | 'day' | 'time'
type ThemeTopic = 'talk' | 'things' | 'duty' | 'learn' | 'friends'

/** What the picker needs of a birth (a part of PlainNatal). */
export interface ActsNatal {
  pillars: { year: string; month: string; day: string; time?: string }
  /** 'YYYY-MM-DD'. */
  birthDate: string
  yongsin: { primary: FiveElement; secondary?: FiveElement; avoid: readonly FiveElement[] }
  /** Birth time unknown: pillars that change inside the birth date. */
  pillarAlts: ReadonlyArray<{ pillar: 'year' | 'month' | 'day'; alt: string }>
}

export interface ActsDay {
  iso: string
  k: DayKind
  ev: PlainEvidence | null
}

export interface MonthActsInput {
  locale: AppLocale
  /** 'YYYY-MM'. */
  ym: string
  days: readonly ActsDay[]
  factsOf: (iso: string) => DayFacts | null | undefined
  natal: ActsNatal
  /** Birth time unknown and the helping elements depend on the hour: false. */
  balanceStable: boolean
}

// ── The birth, in words ─────────────────────────────────────────────

const AREA_OF: Readonly<Record<Sign, ActTopic>> = {
  year: 'home',
  month: 'work',
  day: 'people',
  time: 'making',
}
const SIGNS: readonly Sign[] = ['year', 'month', 'day', 'time']

/** 'Your work sign' / '일'. */
const SIGN_NAME: Readonly<Record<Sign | 'school', { en: string; ko: string }>> = {
  year: { en: 'Your family sign', ko: '가족' },
  month: { en: 'Your work sign', ko: '일' },
  day: { en: 'Your sign for close people', ko: '가까운 사람' },
  time: { en: 'Your project sign', ko: '내 프로젝트' },
  school: { en: 'Your school sign', ko: '학교' },
}
/** Rows of 'Your four signs'. */
const SIGN_ROW: Readonly<Record<Sign | 'school', { en: string; ko: string }>> = {
  year: { en: 'Family', ko: '가족' },
  month: { en: 'Work', ko: '일' },
  day: { en: 'Close people', ko: '가까운 사람' },
  time: { en: 'Projects', ko: '내 프로젝트' },
  school: { en: 'School', ko: '학교' },
}
const SIGN_FROM: Readonly<Record<Sign, { en: string; ko: string }>> = {
  year: { en: 'birth year', ko: '태어난 해' },
  month: { en: 'birth month', ko: '태어난 달' },
  day: { en: 'birth day', ko: '태어난 날' },
  time: { en: 'birth hour', ko: '태어난 시' },
}

const THEME_OF: Readonly<Record<string, ThemeTopic>> = {
  식신: 'talk',
  상관: 'talk',
  편재: 'things',
  정재: 'things',
  편관: 'duty',
  정관: 'duty',
  편인: 'learn',
  정인: 'learn',
  비견: 'friends',
  겁재: 'friends',
}
/** What a day's element stands for, for a birthday of another element: the kind side and the flip side. */
const THEME: Readonly<Record<ThemeTopic, Readonly<Record<Side, { en: string; ko: string }>>>> = {
  talk: {
    do: { en: 'saying what you think', ko: '생각을 말하는' },
    leave: { en: 'too much talk', ko: '말이 많아지기 쉬운' },
  },
  things: {
    do: { en: 'getting things done', ko: '일을 해치우는' },
    leave: { en: 'errands that pile up', ko: '볼일이 쌓이기 쉬운' },
  },
  duty: {
    do: { en: 'keeping promises', ko: '약속을 지키는' },
    leave: { en: 'duties that pile up', ko: '맡은 일이 몰리기 쉬운' },
  },
  learn: {
    do: { en: 'learning and being looked after', ko: '배우고 보살핌받는' },
    leave: { en: 'overthinking', ko: '생각이 많아지기 쉬운' },
  },
  friends: {
    do: { en: 'friends', ko: '친구와 보내는' },
    leave: { en: 'rivals', ko: '경쟁심이 올라오기 쉬운' },
  },
}
/** The controlling cycle, said as things people know. */
const CONTROL: Readonly<Record<FiveElement, { en: string; ko: string }>> = {
  금: { en: 'Metal cuts Wood', ko: '쇠는 나무를 베는데' },
  목: { en: 'Wood breaks up Earth', ko: '나무는 흙을 파고드는데' },
  토: { en: 'Earth dams up Water', ko: '흙은 물을 막는데' },
  수: { en: 'Water puts out Fire', ko: '물은 불을 끄는데' },
  화: { en: 'Fire melts Metal', ko: '불은 쇠를 녹이는데' },
}

const LIFT_TIES: readonly LuckRelationKind[] = ['지지육합', '반합', '지지삼합']
const PULL_TIES: readonly LuckRelationKind[] = ['지지충', '원진', '지지형', '지지해', '지지파']
const TIE_WORDS: Partial<Record<LuckRelationKind, { en: string; ko: string }>> = {
  지지육합: { en: 'are a classic pair', ko: '오래된 짝이에요' },
  반합: { en: 'are a team', ko: '한편이에요' },
  지지삼합: { en: 'are a team', ko: '한편이에요' },
  지지충: { en: 'are opposites', ko: '정반대예요' },
  원진: { en: 'don’t get along', ko: '사이가 나빠요' },
}
/** Engine reasons that do not explain a mark: they point both ways, or are words nobody knows. */
const UNCLEAR = /push and pull|함께 줘요|cycle phase|combination pattern|조합 패턴|기운|흐름/
/** Named days of saju whose plain name says which way they point (used only on that side). */
const GOOD_NAMES = new Set(
  '암록 월덕귀인 천덕귀인 문창 문곡 학당귀인 태극귀인 천주귀인 금여성 천의성 천문성 건록 장성 반안'.split(
    ' '
  )
)
const HARD_NAMES = new Set('겁살 재살 천살 월살 망신 육해 현침 백호 양인'.split(' '))
const GOOD_STAGES = new Set('장생 관대 건록 제왕 양'.split(' '))
const HARD_STAGES = new Set('목욕 쇠 병 사 묘 절'.split(' '))
const RUB = { en: 'rub each other the wrong way', ko: '자꾸 부딪쳐요' }

/** 'an Ox', 'a Rabbit'. */
const an = (w: string) => `${/^[AEIOU]/.test(w) ? 'an' : 'a'} ${w}`
/** 'Wood or Fire' · 'Wood, Fire or Water'. */
const listEn = (xs: readonly string[], join: 'and' | 'or') =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${join} ${xs[xs.length - 1]}`
/** '나무나 불' · '흙과 쇠'. */
const listKo = (xs: readonly string[], join: 'and' | 'or') =>
  xs.reduce(
    (s, w) => (s ? `${join === 'or' ? josa(s, '이나', '나') : josa(s, '과', '와')} ${w}` : w),
    ''
  )

interface ChartFacts {
  /** Element of the birthday, null when the birth hour could change it. */
  own: FiveElement | null
  helps: FiveElement[]
  avoid: FiveElement[]
  /** Parts of the chart: two for each pillar. */
  total: number
  heavy: number
  count: (e: FiveElement) => number
  helpers: ReadonlySet<string>
  /** Animals (branches) of the pillars that hold for every hour of the birth date. */
  signs: Partial<Record<Sign, string>>
  balanceStable: boolean
}

function chartFacts(natal: ActsNatal, balanceStable: boolean): ChartFacts {
  const p = natal.pillars
  const parts = SIGNS.flatMap((s) => {
    const x = p[s]
    return x ? [STEM_ELEMENT[x[0]], BRANCH_ELEMENT_KO[x[1]]] : []
  })
  const { primary, secondary, avoid } = natal.yongsin
  const helps = [primary, ...(secondary && secondary !== primary ? [secondary] : [])]
  const dayStems = [
    p.day[0],
    ...natal.pillarAlts.filter((a) => a.pillar === 'day').map((a) => a.alt[0]),
  ]
  const own = STEM_ELEMENT[p.day[0]]
  const signs: Partial<Record<Sign, string>> = {}
  for (const s of SIGNS) {
    const x = p[s]
    if (x && !natal.pillarAlts.some((a) => a.pillar === s)) signs[s] = x[1]
  }
  return {
    own: dayStems.every((x) => STEM_ELEMENT[x] === own) ? own : null,
    helps,
    avoid: [...new Set(avoid)].filter((e) => !helps.includes(e)),
    total: parts.length,
    heavy: parts.filter((e) => avoid.includes(e) && !helps.includes(e)).length,
    count: (e) => parts.filter((x) => x === e).length,
    helpers: new Set(
      (CHEONEUL_GWIIN_MAP[p.day[0]] ?? []).filter((b) =>
        dayStems.every((x) => CHEONEUL_GWIIN_MAP[x]?.includes(b))
      )
    ),
    signs,
    balanceStable,
  }
}

// ── The reasons of a day ────────────────────────────────────────────

type Reason =
  | { kind: 'element'; side: Side; size: number; topic: ActTopic }
  | { kind: 'helper'; side: Side; size: number; topic: ActTopic }
  | {
      kind: 'animal'
      side: Side
      size: number
      topic: ActTopic
      sign: Sign
      tie: LuckRelationKind
    }
  | { kind: 'theme'; side: Side; size: number; topic: ThemeTopic }
  /** Only for `mark`: a named day of saju or its place in the 12 stages. Touches no part of life. */
  | { kind: 'name'; side: Side; size: number; said: { en: string; ko: string } }

function nameWords(key: string, text: string, side: Side): { en: string; ko: string } | null {
  if (key.startsWith('marker:')) {
    const k = key.slice(7)
    if (!(side === 'do' ? GOOD_NAMES : HARD_NAMES).has(k)) return null
    const { en, ko } = MARKER[k].label
    return {
      en: `Korean astrology calls it ${an(en).replace(en, `“${en}”`)} for you.`,
      ko: `사주에서는 나에게 ‘${ko}’이에요.`,
    }
  }
  if (key !== 'stage') return null
  const st = Object.entries(STAGE).find(
    ([, w]) => text.includes(`“${w.name.en}”`) || text.includes(`‘${w.name.ko}’`)
  )
  if (!st || !(side === 'do' ? GOOD_STAGES : HARD_STAGES).has(st[0])) return null
  return {
    en: `In your birth chart that day is ${st[1].gloss.en}.`,
    ko: `내 사주에서는 ${josa(st[1].gloss.ko, '이에요', '예요')}.`,
  }
}

/** The everyday reasons among the counted ones, biggest first. */
function reasonsOf(ev: PlainEvidence, facts: DayFacts, c: ChartFacts, minor: boolean): Reason[] {
  const out: Reason[] = []
  for (const g of ev.groups) {
    if (g.tag.dir === 'mix') continue
    const side: Side = g.lift > g.pull ? 'do' : 'leave'
    const size = Math.max(g.lift, g.pull)
    if (g.key === 'stem') {
      // Has lines of its own only when the birth element is unsure: a good day is one for getting things
      // done or for friends, "too much of it already" is one for not adding more.
      const topics =
        side === 'do' ? (['things', 'friends'] as const) : (['duty', 'things'] as const)
      for (const topic of topics) out.push({ kind: 'element', side, size, topic })
      continue
    }
    const named = nameWords(g.key, g.text, side)
    if (named) {
      out.push({ kind: 'name', side, size, said: named })
      continue
    }
    if (g.key === 'marker:천을귀인') {
      if (side === 'do' && c.helpers.has(facts.pillar.branch))
        out.push({ kind: 'helper', side, size, topic: 'help' })
      continue
    }
    const m = /^rel:(.)\|(year|month|day|time)\|b$/.exec(g.key)
    if (!m) continue
    const sign = m[2] as Sign
    if (!c.signs[sign]) continue
    const kinds = facts.relations.filter((r) => r.natalPillar === sign).map((r) => r.kind)
    const tie = (side === 'do' ? LIFT_TIES : PULL_TIES).find((k) => kinds.includes(k))
    if (!tie) continue
    const topic = minor && sign === 'month' ? 'duty' : AREA_OF[sign]
    out.push({ kind: 'animal', side, size, topic, sign, tie })
  }
  return out.sort((a, b) => b.size - a.size)
}

// ── The because sentences ───────────────────────────────────────────

/** A sentence about the day. `intro` says which day it is ("It’s a Monkey day."). */
interface Because {
  intro: string
  /** Reads well after the intro. */
  after: string
  /** Stands alone, when the day has already been named above it. */
  alone: string
}

function animalWords(
  r: Extract<Reason, { kind: 'animal' }>,
  facts: DayFacts,
  c: ChartFacts,
  minor: boolean,
  L: AppLocale
): Because {
  const x = facts.pillar.branch
  const y = c.signs[r.sign] ?? ''
  const S = SIGN_NAME[minor && r.sign === 'month' ? 'school' : r.sign]
  const X = ANIMAL[x][L]
  const Y = ANIMAL[y][L]
  const v = (TIE_WORDS[r.tie] ?? RUB)[L]
  if (L === 'ko') {
    const sign = `내 사주에서 ${josa(S.ko, '은', '는')} ${Y} 자리인데`
    const both =
      x === y
        ? '같은 동물 둘은 서로 걸려요.'
        : `${josa(X, '과', '와')} ${josa(Y, '은', '는')} ${v}.`
    return { intro: `${X}의 날이에요.`, after: `${sign}, ${both}`, alone: `${sign}, ${both}` }
  }
  const intro = `It’s ${an(X)} day.`
  if (x === y) {
    const s = `${S.en} is the ${Y} too, and two of a kind crowd each other.`
    return { intro, after: s, alone: s }
  }
  return {
    intro,
    after: `${S.en} is the ${Y}, and those two ${v}.`,
    alone: `${S.en} is the ${Y}, and ${X} and ${Y} ${v}.`,
  }
}

function helperWords(facts: DayFacts, L: AppLocale): Because {
  const X = ANIMAL[facts.pillar.branch][L]
  if (L === 'ko') {
    const s = `${josa(X, '은', '는')} 나를 돕는 동물 둘 가운데 하나예요.`
    return { intro: `${X}의 날이에요.`, after: s, alone: s }
  }
  const s = `The ${X} is one of your two helper animals.`
  return { intro: `It’s ${an(X)} day.`, after: s, alone: s }
}

function themeWords(
  topic: ThemeTopic,
  side: Side,
  facts: DayFacts,
  own: FiveElement,
  L: AppLocale
): Because {
  const e = STEM_ELEMENT[facts.pillar.stem]
  const E = ELEMENT_WORD[e][L]
  const O = ELEMENT_WORD[own][L]
  const w = THEME[topic][side][L]
  if (L === 'ko') {
    const intro = `${E}의 날이에요.`
    if (e === own)
      return {
        intro,
        after: `나도 ${O}의 날에 태어나서, ${w} 날이에요.`,
        alone: `나도 ${O}의 날에 태어나서, ${E}의 날은 ${w} 날이에요.`,
      }
    return {
      intro,
      after: `${O}의 날에 태어난 사람에게는 ${w} 날이에요.`,
      alone: `${O}의 날에 태어난 사람에게 ${E}의 날은 ${w} 날이에요.`,
    }
  }
  const intro = `It’s ${an(E)} day.`
  if (e === own) {
    const twice = side === 'do' ? 'two alike make a day for friends' : `two alike can mean ${w}`
    return {
      intro,
      after: `You were born on one too, and ${twice}.`,
      alone: `You were born on ${an(O)} day too, and ${twice}.`,
    }
  }
  const someone = `For someone born on ${an(O)} day`
  return side === 'do'
    ? {
        intro,
        after: `${someone}, that’s a day for ${w}.`,
        alone: `${someone}, ${an(E)} day is for ${w}.`,
      }
    : {
        intro,
        after: `${someone}, that can mean ${w}.`,
        alone: `${someone}, ${an(E)} day can mean ${w}.`,
      }
}

/**
 * Why the day's element makes it a good or a slow day for this chart. null when nothing sure can be said
 * (birth time unknown and the balance or the birth element depends on the hour).
 */
function elementWords(side: Side, facts: DayFacts, c: ChartFacts, L: AppLocale): string | null {
  const e = STEM_ELEMENT[facts.pillar.stem]
  const E = ELEMENT_WORD[e][L]
  const own = c.own ? ELEMENT_WORD[c.own][L] : null
  const heavy = c.avoid.length > 0 && c.heavy * 2 >= c.total
  const avoid = c.avoid.map((x) => ELEMENT_WORD[x][L])
  const ko = L === 'ko'
  if (side === 'do') {
    if (!c.balanceStable) return null
    if (c.helps.includes(e)) {
      if (heavy)
        return ko
          ? `내 사주 ${c.total}글자 가운데 ${c.heavy}개가 ${josa(listKo(avoid, 'or'), '이라서', '라서')}, ${josa(E, '이', '가')} 균형을 잡아 줘요.`
          : `${c.heavy} of the ${c.total} parts of your birth chart are ${listEn(avoid, 'or')}, and ${E} balances them.`
      const n = c.count(e)
      if (n === 0)
        return ko
          ? `내 사주 ${c.total}글자에 ${josa(E, '이', '가')} 하나도 없어서, ${E}의 날이 도움이 돼요.`
          : `None of the ${c.total} parts of your birth chart is ${E}, so ${an(E)} day helps.`
      if (n === 1)
        return ko
          ? `내 사주 ${c.total}글자에 ${josa(E, '이', '가')} 하나뿐이라서, ${E}의 날이 도움이 돼요.`
          : `Only 1 of the ${c.total} parts of your birth chart is ${E}, so ${an(E)} day helps.`
      const most = c.helps[0] === e
      return ko
        ? `${josa(E, '은', '는')} 내 사주에 ${most ? '가장 ' : ''}도움이 돼요.`
        : `${E} is the element that helps your birth chart ${most ? 'most' : 'too'}.`
    }
    return ko
      ? `${josa(E, '은', '는')} 내 사주와 잘 맞아요.`
      : `${E} works well in your birth chart.`
  }
  if (c.balanceStable && c.avoid.includes(e) && heavy)
    return ko
      ? `내 사주 ${c.total}글자 가운데 벌써 ${c.heavy}개가 ${josa(listKo(avoid, 'or'), '이에요', '예요')}.`
      : `${c.heavy} of the ${c.total} parts of your birth chart are ${listEn(avoid, 'or')} already.`
  const topic = THEME_OF[facts.tenGod]
  if (own && topic === 'duty')
    return ko
      ? `${CONTROL[e].ko}, 나는 ${own}의 날에 태어났어요.`
      : `${CONTROL[e].en}, and you were born on ${an(own)} day.`
  if (own && topic === 'things')
    return ko
      ? `${own}의 날에 태어난 사람에게 ${josa(E, '은', '는')} 힘이 많이 들어요.`
      : `${E} takes effort for someone born on ${an(own)} day.`
  if (own && topic === 'talk')
    return ko
      ? `${josa(E, '은', '는')} ${own}의 날에 태어난 사람의 힘을 많이 써요.`
      : `${E} takes a lot out of someone born on ${an(own)} day.`
  if (!c.balanceStable) return null
  if (c.avoid.includes(e))
    return ko
      ? `내 사주에는 ${josa(E, '이', '가')} 더 필요하지 않아요.`
      : `Your birth chart doesn’t need more ${E}.`
  return ko
    ? `${josa(E, '은', '는')} 내 사주와 잘 맞지 않아요.`
    : `${E} doesn’t sit easily in your birth chart.`
}

/** '`It’s an Earth Rooster day.`' / '`흙 닭의 날이에요.`' */
const dayIntro = (facts: DayFacts, L: AppLocale) => {
  const e = ELEMENT_WORD[STEM_ELEMENT[facts.pillar.stem]][L]
  const a = ANIMAL[facts.pillar.branch][L]
  return L === 'ko' ? `${e} ${a}의 날이에요.` : `It’s ${an(e)} ${a} day.`
}

// ── Which list, which line ──────────────────────────────────────────

const dowOf = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay()
/** Family days on which shops and museums are mostly shut. */
const SHUT = new Set(['01-01', '12-24', '12-25', '12-31'])

/** Days off of a month: public holidays of the reader's calendar, Dec 24, Dec 31, the day after Thanksgiving. */
function daysOff(ym: string, L: AppLocale): { free: Set<string>; shut: Set<string> } {
  const [y, m] = ym.split('-').map(Number)
  const free = new Set(holidaysInMonth(y, m, L).map((h) => h.iso))
  const shut = new Set<string>()
  for (const md of SHUT) {
    if (!md.startsWith(ym.slice(5))) continue
    free.add(`${ym.slice(0, 4)}-${md}`)
    shut.add(`${ym.slice(0, 4)}-${md}`)
  }
  if (L === 'en') {
    // A fixed holiday on a Saturday or Sunday is taken on the Friday before or the Monday after.
    for (const iso of [...free]) {
      if (!/-(?:01-01|06-19|07-04|11-11|12-25)$/.test(iso)) continue
      const shift = { 0: 1, 6: -1 }[dowOf(iso) as 0 | 6]
      if (shift) free.add(`${ym}-${String(Number(iso.slice(8)) + shift).padStart(2, '0')}`)
    }
    if (m === 11) {
      const t = nthWeekday(y, 11, 4, 4)
      shut.add(`${ym}-${t}`)
      free.add(`${ym}-${t + 1}`)
    }
  }
  return { free, shut }
}

const ST = STEMS.map((s) => s.name)
const BR = BRANCHES.map((b) => b.name)
/** Same birthday, same lines on every device. */
export function seedOf(p: ActsNatal['pillars']): number {
  return SIGNS.reduce((s, k, i) => {
    const x = p[k]
    return x ? s + (i + 1) * (ST.indexOf(x[0]) + BR.indexOf(x[1])) : s
  }, 0)
}

function ageOn(birthDate: string, iso: string): number {
  const y = Number(iso.slice(0, 4)) - Number(birthDate.slice(0, 4))
  return iso.slice(5) < birthDate.slice(5) ? y - 1 : y
}

type Table = Readonly<Partial<Record<ActTopic, Readonly<Record<ActPart, readonly ActRow[]>>>>>
const TABLE: Readonly<Record<Side, Table>> = { do: DO_LINES, leave: LEAVE_LINES }

/** iso → what to do and what to leave. A day without evidence or without any sure reason is left out. */
export function monthActs(input: MonthActsInput): Map<string, DayActs> {
  const { locale: L, ym, natal } = input
  const c = chartFacts(natal, input.balanceStable)
  const seed = seedOf(natal.pillars)
  const monthNo = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5))
  const off = daysOff(ym, L)
  /** 'do|work|week' → rows already taken this month. */
  const used = new Map<string, Set<number>>()
  const out = new Map<string, DayActs>()

  for (const day of input.days) {
    const facts = input.factsOf(day.iso)
    if (!facts || !day.ev) continue
    const minor = isMinorAge(ageOn(natal.birthDate, day.iso))
    const dow = dowOf(day.iso)
    const part: ActPart = dow === 0 || dow === 6 || off.free.has(day.iso) ? 'free' : 'week'
    const shut = off.shut.has(day.iso)
    const fits = (r: ActRow) => !(r[2] === 'open' && shut) && !(r[2] === 'grown' && minor)

    const reasons = reasonsOf(day.ev, facts, c, minor)
    const markSide: Side | null =
      day.k === 'good' || day.k === 'best' ? 'do' : day.k === 'easy' ? 'leave' : null
    const element = reasons.find((r) => r.kind === 'element')
    const theme = THEME_OF[facts.tenGod]
    const candidates = (side: Side): Reason[] => [
      ...reasons.filter(
        (r) =>
          r.side === side &&
          r.kind !== 'name' &&
          (r.kind !== 'element' || (!c.own && elementWords(side, facts, c, L) !== null))
      ),
      ...(c.own && theme
        ? [
            {
              kind: 'theme' as const,
              side,
              size: element?.side === side ? element.size : 0,
              topic: theme,
            },
          ]
        : []),
    ]
    const lists = { do: candidates('do'), leave: candidates('leave') }
    const top = (l: Reason[]) => Math.max(-1, ...l.map((r) => r.size))
    let lead: Side = markSide ?? (top(lists.do) >= top(lists.leave) ? 'do' : 'leave')
    // Nothing sure on the mark's side (birth time unknown): no row may contradict the mark.
    if (!lists[lead].length) {
      if (markSide) continue
      lead = lead === 'do' ? 'leave' : 'do'
      if (!lists[lead].length) continue
    }
    const second: Side = lead === 'do' ? 'leave' : 'do'

    const topicOf = (r: Reason): ActTopic => (r.kind === 'name' ? 'help' : r.topic)
    const keyOf = (side: Side, t: ActTopic) => `${side}|${t}|${part}`
    const left = (side: Side, t: ActTopic) => {
      const rows = TABLE[side][t]?.[part] ?? []
      const seen = used.get(keyOf(side, t))
      return rows.filter((r, i) => fits(r) && !seen?.has(i)).length
    }
    // The biggest reason whose list still has a new line; else the biggest one.
    const choose = (side: Side, not?: ActTopic): Reason | null => {
      const ok = lists[side].filter((r) => topicOf(r) !== not)
      return ok.find((r) => left(side, topicOf(r)) > 0) ?? ok[0] ?? null
    }
    const line = (side: Side, t: ActTopic): string => {
      const L2 = L === 'ko' ? 1 : 0
      if (day.k === 'best' && side === 'do') {
        const rows = BEST_LINES[t][part].filter(fits)
        return rows[(seed + monthNo) % rows.length][L2]
      }
      const rows = TABLE[side][t]?.[part] ?? []
      const key = keyOf(side, t)
      const seen = used.get(key) ?? new Set<number>()
      used.set(key, seen)
      const start = (seed + monthNo * 3) % rows.length
      const order = rows.map((_, i) => (start + i) % rows.length).filter((i) => fits(rows[i]))
      if (order.every((i) => seen.has(i))) seen.clear()
      const i = order.find((x) => !seen.has(x)) ?? order[0]
      seen.add(i)
      return rows[i][L2]
    }
    const words = (r: Reason): Because => {
      if (r.kind === 'animal') return animalWords(r, facts, c, minor, L)
      if (r.kind === 'helper') return helperWords(facts, L)
      if (r.kind === 'theme') return themeWords(r.topic, r.side, facts, c.own as FiveElement, L)
      const s = r.kind === 'name' ? r.said[L] : (elementWords(r.side, facts, c, L) ?? '')
      const E = ELEMENT_WORD[STEM_ELEMENT[facts.pillar.stem]][L]
      return { intro: L === 'ko' ? `${E}의 날이에요.` : `It’s ${an(E)} day.`, after: s, alone: s }
    }

    const first = choose(lead) as Reason
    const other = choose(second, topicOf(first))
    const act = (r: Reason, isLead: boolean): DayAct => {
      const w = words(r)
      return {
        text: line(r.side, topicOf(r)),
        why: isLead ? `${w.intro} ${w.after}` : w.alone,
        ...(isLead ? { short: w.alone } : {}),
        topic: topicOf(r),
      }
    }
    const a = act(first, true)
    const b = other ? act(other, false) : null

    let mark: string | null = null
    if (markSide) {
      // The biggest reason that can be said for sure.
      const best = reasons.find((r) => r.side === markSide && words(r).after !== '')
      const same =
        best &&
        best.kind === first.kind &&
        (best.kind !== 'animal' || (first.kind === 'animal' && best.sign === first.sign))
      if (best && !same) mark = `${dayIntro(facts, L)} ${words(best).alone}`
      // The engine's own short reason, but never one that points both ways, and none that could hang on
      // an unknown birth hour.
      const short = day.ev.because.short
      if (!best && short && natal.pillars.time && !UNCLEAR.test(short)) mark = short
    }
    out.set(day.iso, {
      lead,
      do: lead === 'do' ? a : b,
      leave: lead === 'do' ? b : a,
      mark,
      name:
        L === 'ko'
          ? `${dayIntro(facts, L).replace(/이에요\.$/, '')}(${facts.pillar.stem}${facts.pillar.branch})`
          : `${pillarWords(`${facts.pillar.stem}${facts.pillar.branch}`, L).replace(/^(Yin|Yang) /, '')} day`,
    })
  }
  return out
}

// ── The month: who the reader is, what the good days have in common ──

/** The line under the birthday, the line under the month, and the four signs. Only counted facts. */
export function monthKey(input: MonthActsInput, minor: boolean): MonthKey {
  const { locale: L, natal } = input
  const c = chartFacts(natal, input.balanceStable)
  const ko = L === 'ko'
  const own = c.own ? ELEMENT_WORD[c.own][L] : null
  const helps = c.helps.map((e) => ELEMENT_WORD[e][L])

  let who: MonthKey['who'] = null
  if (own) {
    const born = ko
      ? `사주에서 나는 ${own}의 날에 태어났어요.`
      : `In Korean astrology you were born on ${an(own)} day.`
    if (c.balanceStable)
      who = {
        text: ko
          ? `${born} ${listKo(helps, 'and')}의 날이 가장 잘 맞아요.`
          : `${born} ${listEn(helps, 'and')} days suit you best.`,
      }
    else
      who = {
        text: born,
        // The part that asks for the birth time is a link on the page.
        ask: ko ? '태어난 시각을 넣으면' : 'Add your birth time',
        rest: ko ? '어떤 날이 잘 맞는지 보여요.' : 'to see which days suit you best.',
      }
  }

  let under: string | null = null
  if (c.balanceStable) {
    const good = input.days.filter((d) => d.k === 'good' || d.k === 'best')
    const on = good.filter((d) => {
      const f = input.factsOf(d.iso)
      return !!f && c.helps.includes(STEM_ELEMENT[f.pillar.stem])
    }).length
    const n = good.length
    const list = ko ? listKo(helps, 'or') : listEn(helps, 'or')
    if (n >= 2 && on === n)
      under = ko
        ? `좋은 날 ${n}일이 모두 ${list}의 날이에요.`
        : `${n === 2 ? 'Both' : `All ${n}`} good days are ${list} days.`
    else if (n >= 3 && on * 3 >= n * 2)
      under = ko
        ? `좋은 날 ${n}일 가운데 ${on}일이 ${list}의 날이에요.`
        : `${on} of your ${n} good days are ${list} days.`
  }

  const signs: SignRow[] = []
  for (const s of SIGNS) {
    const b = c.signs[s]
    if (!b) continue
    signs.push({
      part: SIGN_ROW[minor && s === 'month' ? 'school' : s][L],
      animal: ANIMAL[b][L],
      from: SIGN_FROM[s][L],
    })
  }
  const helpers = [...c.helpers].map((b) => ANIMAL[b][L])
  return { who, under, signs, helpers: helpers.length === 2 ? helpers : [] }
}

/** Is the reader under 19 on the first day of this month? */
export const minorInMonth = (birthDate: string, ym: string): boolean =>
  isMinorAge(ageOn(birthDate, `${ym}-01`))
