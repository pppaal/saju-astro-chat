/** The four pillars and the five elements, as words. Everything the saju half of the report rests on. */

import {
  getHanjaRich,
  getIljuArchetype,
  getRelationMeaning,
  getSibsinCategory,
  SIBSIN_NAME_TO_CATEGORY,
  type RelationCategory,
  type SibsinState,
} from '@/lib/chart-dictionary'
import { getShinsalInterpretation, shinsalDisplayText } from '@/lib/saju/interpretations'
import { ELEMENT_REMEDY } from '@/components/report/atoms/interpretations'
import { ELEMENTS } from '@/components/report/integrated/reportTypes'
import {
  normalizeStrength,
  type StrengthState,
} from '@/components/report/integrated/viral/viralArchetype'
import {
  character,
  ELEMENT_KEYS,
  elementName,
  elementText,
  roleOf,
  stageOf,
  type Bilingual,
  type Character,
  type ElementKey,
  type Lang,
  type Role,
} from './labels'
import { structureOf, type FullReportData } from './typeFacts'

export type PillarKey = 'hour' | 'day' | 'month' | 'year'
export const PILLAR_KEYS: readonly PillarKey[] = ['hour', 'day', 'month', 'year']

export interface Pillar {
  key: PillarKey
  /** The top character of the day is the person. */
  you: boolean
  top: Character & { role: Role | null }
  bottom: Character & { role: Role | null }
  /** Inside the lower character, the strongest first. */
  hidden: (Character & { weight: 'main' | 'mid' | 'sub' })[]
  stage: Role | null
}

export interface Star {
  name: string
  /** Which pillars it sits on. */
  on: string
  meaning: string
}

export interface Interaction {
  name: string
  /** '寅申' */
  pair: string
  meaning: string
}

const PILLAR_OF: Record<string, PillarKey> = { Hr: 'hour', Day: 'day', Mo: 'month', Yr: 'year' }

export const PILLAR_NAMES: Record<PillarKey, Bilingual> = {
  hour: { ko: '시', en: 'Hour' },
  day: { ko: '일', en: 'Day' },
  month: { ko: '월', en: 'Month' },
  year: { ko: '년', en: 'Year' },
}

const INTERACTIONS: Record<string, Bilingual> = {
  천간합: { ko: '위 글자끼리 손잡음', en: 'Two top characters join hands' },
  천간충: { ko: '위 글자끼리 부딪힘', en: 'Two top characters clash' },
  지지육합: { ko: '아래 글자 둘이 짝', en: 'Two lower characters pair up' },
  지지삼합: { ko: '아래 글자 셋이 한 팀', en: 'Three lower characters form a team' },
  지지방합: { ko: '같은 계절끼리 뭉침', en: 'Characters of one season gather' },
  지지충: { ko: '아래 글자끼리 정면충돌', en: 'Two lower characters clash head-on' },
  지지형: { ko: '서로 깎고 긁힘', en: 'They wear each other down' },
  지지파: { ko: '깨고 흩뜨림', en: 'One breaks up the other' },
  지지해: { ko: '은근히 해침', en: 'They quietly harm each other' },
  원진: { ko: '미묘하게 거슬림', en: 'They get on each other’s nerves' },
  공망: { ko: '비어 힘 안 실림', en: 'An empty place' },
}

export interface ElementFacts {
  key: ElementKey
  name: string
  count: number
  nature: string
  /** What its absence can feel like. Empty unless the chart has none of it. */
  missing: string
  needed: boolean
  heavy: boolean
}

export interface SajuFacts {
  /** The person in one sentence, by the day character. */
  you: Character & { text: string; careers: string[] }
  pillars: Pillar[]
  /** False when the birth time is missing: then there are only three pillars. */
  hourKnown: boolean
  /** 'A great tree in the forest', with its strong and weak side. */
  dayType: {
    pillar: string
    text: string
    strength: string
    weakness: string
    career: string
    love: string
  } | null
  stars: Star[]
  interactions: Interaction[]
  elements: ElementFacts[]
  strength: StrengthState
  rooted: boolean | null
  /** The two characters that carry little weight. */
  empty: string[]
  climate: { element: string; rating: number } | null
  needs: { first: ElementKey | null; second: ElementKey | null; avoid: ElementKey[] }
  structure: {
    tagline: string
    /** True when the engine only estimates it. */
    tentative: boolean
    personality: string
    careers: string[]
    love: string
    advice: string
  } | null
  /** The part that the lower character of the day plays: close relationships. */
  close: { role: string; title: string; meaning: string; advice: string } | null
}

/** What helps with the element somebody needs most: a color, a direction and things to do. */
export function remedyOf(key: string | null, lang: Lang) {
  const remedy = key ? ELEMENT_REMEDY[ELEMENTS[key]?.ko] : undefined
  return remedy
    ? {
        color: remedy.color[lang],
        direction: remedy.direction[lang],
        activity: remedy.activity[lang],
      }
    : null
}

function pillarsOf({ saju }: FullReportData, lang: Lang): Pillar[] {
  return PILLAR_KEYS.filter((key) => character(saju.pillars[key].stem, lang).sound !== '').map(
    (key) => {
      const pillar = saju.pillars[key]
      return {
        key,
        you: key === 'day',
        top: {
          ...character(pillar.stem, lang),
          role: key === 'day' ? null : roleOf(pillar.sibsinStem, lang),
        },
        bottom: {
          ...character(pillar.branch, lang),
          role: roleOf(pillar.sibsinBranch, lang),
        },
        hidden: pillar.jijanggan
          .filter(({ g }) => g)
          .map(({ g, layer }) => ({ ...character(g, lang), weight: layer })),
        stage: stageOf(pillar.twelveStage, lang),
      }
    }
  )
}

/** The good ones first. A star that sits on two pillars stands here once. */
function starsOf({ saju, isMinor }: FullReportData, lang: Lang): Star[] {
  const stars = new Map<string, Star & { places: string[] }>()
  for (const star of [...saju.natalShinsal].sort((a, b) => (b.polarity ?? 0) - (a.polarity ?? 0))) {
    const text = getShinsalInterpretation(star.ko)
    const place = PILLAR_OF[star.pillarEn ?? '']
    const where = place ? PILLAR_NAMES[place][lang] : star.pillar
    const known = stars.get(star.ko)
    if (known) {
      if (!known.places.includes(where)) known.places.push(where)
      continue
    }
    stars.set(star.ko, {
      name: lang === 'en' ? (text?.name_en ?? star.ko) : star.ko,
      on: '',
      places: [star.sub ? `${where} (${star.sub})` : where],
      meaning: text ? shinsalDisplayText(text, star.ko, lang, !!isMinor) : '',
    })
  }
  return [...stars.values()].map(({ places, ...star }) => ({ ...star, on: places.join(', ') }))
}

/** The dictionary knows each pair in one order only. */
const meaningOfPair = (category: RelationCategory, pair: string, lang: Lang): string =>
  (
    getRelationMeaning(category, pair, lang) ??
    getRelationMeaning(category, [...pair].reverse().join(''), lang)
  )?.meaning ?? ''

function closeOf({ saju, sibsinCategoryCount }: FullReportData, lang: Lang): SajuFacts['close'] {
  const name = saju.pillars.day.sibsinBranch || saju.pillars.month.sibsinBranch || ''
  const group = SIBSIN_NAME_TO_CATEGORY[name]
  if (!group) return null
  const count = sibsinCategoryCount?.[group]
  // How strong it is follows from how often it stands in the whole chart, not from the day alone.
  let state: SibsinState = 'balanced'
  if (count === 0) state = 'missing'
  else if (count !== undefined && count >= 3) state = 'dominant'
  const text = getSibsinCategory(group, state, lang)
  return text
    ? {
        role: roleOf(name, lang)?.name ?? name,
        title: text.title,
        meaning: text.meaning,
        advice: text.advice ?? '',
      }
    : null
}

export function sajuFacts(data: FullReportData, lang: Lang): SajuFacts {
  const { saju, geokgukMeta, isMinor } = data
  const day = getHanjaRich(saju.dayMaster, lang) as {
    nature?: string
    as_daymaster?: string
    career?: string[]
  } | null
  const dayType = getIljuArchetype(`${saju.pillars.day.stem}${saju.pillars.day.branch}`, lang)
  const structure = structureOf(data, lang)
  const { primary, secondary, avoid } = saju.yongsin
  const pillars = pillarsOf(data, lang)
  return {
    you: {
      ...character(saju.dayMaster, lang),
      text: day?.as_daymaster ?? day?.nature ?? '',
      careers: isMinor ? [] : (day?.career ?? []),
    },
    pillars,
    hourKnown: pillars.some(({ key }) => key === 'hour'),
    dayType: dayType && {
      pillar: `${saju.pillars.day.stem}${saju.pillars.day.branch}`,
      text: dayType.character,
      strength: dayType.strength,
      weakness: dayType.weakness,
      career: isMinor ? '' : dayType.career,
      love: isMinor ? '' : dayType.love,
    },
    stars: starsOf(data, lang),
    interactions: saju.natalRelations.map(({ type, category, pair, detail }) => ({
      name: INTERACTIONS[type]?.[lang] ?? type,
      pair: pair ?? (lang === 'ko' ? detail : ''),
      meaning: category && pair ? meaningOfPair(category as RelationCategory, pair, lang) : '',
    })),
    elements: ELEMENT_KEYS.map((key) => {
      const count = saju.fiveElements[key] ?? 0
      const { nature, missing } = elementText(key, lang)
      return {
        key,
        name: elementName(key, lang),
        count,
        nature,
        missing: count === 0 ? missing : '',
        needed: primary === key,
        heavy: avoid.includes(key),
      }
    }),
    strength: normalizeStrength(saju.strength),
    rooted: saju.rooted ?? null,
    empty: saju.gongmang ?? [],
    climate: saju.johuYongsin
      ? { element: elementName(saju.johuYongsin.primary, lang), rating: saju.johuYongsin.rating }
      : null,
    needs: {
      first: primary as ElementKey | null,
      second: (secondary as ElementKey | undefined) ?? null,
      avoid: avoid as ElementKey[],
    },
    structure: structure && {
      tagline: structure.tagline,
      tentative: !!geokgukMeta?.fallback || geokgukMeta?.confidence === 'medium',
      personality: structure.personality,
      careers: isMinor ? [] : (structure.career ?? []),
      love: isMinor ? '' : structure.love,
      advice: isMinor ? '' : structure.advice,
    },
    close: closeOf(data, lang),
  }
}
