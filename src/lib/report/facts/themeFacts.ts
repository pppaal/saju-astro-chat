/** The readings of the report, sorted by what people ask about: themselves, love, work, money, growth. */

import type { CrossRowOut } from '@/components/report/integrated/adapter'
import type { ReportData } from '@/components/report/integrated/reportTypes'
import {
  buildHealthCard,
  groupByTheme,
  THEME_DEFS,
} from '@/components/report/integrated/reportThemes'
import { tallyCrossRows } from '@/lib/report/natalCross'
import type { Bilingual, Lang } from './labels'

export type Tone = CrossRowOut['tone']

/** A plain name for each thing the two systems are compared on, and what is meant by it. */
const AREAS: Record<string, { name: Bilingual; about: Bilingual }> = {
  identity: {
    name: { ko: '정체성', en: 'Identity' },
    about: { ko: '내가 나답게 느껴지는 핵심 결', en: 'the core that feels most like you' },
  },
  needs: {
    name: { ko: '욕망', en: 'Inner needs' },
    about: { ko: '마음 깊이 진짜로 채우고 싶은 것', en: 'what you most want filled inside' },
  },
  socialRole: {
    name: { ko: '사회역할', en: 'Your role' },
    about: { ko: '밖에서 맡으면 빛나는 자리', en: 'the role that suits you in the world' },
  },
  fortune: {
    name: { ko: '길흉', en: 'Luck' },
    about: { ko: '일이 비교적 잘 풀리는 흐름의 결', en: 'where things tend to flow your way' },
  },
  relations: {
    name: { ko: '관계', en: 'Relationships' },
    about: { ko: '사람과 이어지고 거리를 두는 방식', en: 'how you connect and keep distance' },
  },
  strength: {
    name: { ko: '강점', en: 'Strength' },
    about: { ko: '꾸준히 기댈 수 있는 단단한 힘', en: 'a steady strength you can lean on' },
  },
  temperament: {
    name: { ko: '기질', en: 'Temperament' },
    about: { ko: '평소 마음이 움직이는 기본 성향', en: 'how you are on an ordinary day' },
  },
  energy: {
    name: { ko: '에너지', en: 'Energy' },
    about: { ko: '힘을 주로 쏟는 방향', en: 'where your energy tends to flow' },
  },
  drive: {
    name: { ko: '추진력', en: 'Drive' },
    about: {
      ko: '목표가 생기면 끝까지 미는 힘',
      en: 'the push to see a goal all the way through',
    },
  },
  keyTrait: {
    name: { ko: '핵심 성향', en: 'Main trait' },
    about: { ko: '한마디로 요약되는 대표 색깔', en: 'the trait that stands out most' },
  },
  romance: {
    name: { ko: '연애·매력', en: 'Love and attraction' },
    about: { ko: '사람을 끌고 사랑을 다루는 결', en: 'how you draw people in and love' },
  },
  expression: {
    name: { ko: '소통·표현', en: 'Voice' },
    about: { ko: '생각을 말과 글로 나누는 방식', en: 'how you share ideas in words' },
  },
  movement: {
    name: { ko: '이동·변화', en: 'Movement and change' },
    about: { ko: '새 환경으로 옮겨가는 흐름', en: 'your pull toward change and new ground' },
  },
  spirit: {
    name: { ko: '예술·영성', en: 'Art and spirit' },
    about: { ko: '아름다움과 깊은 의미를 향한 마음', en: 'a pull toward beauty and meaning' },
  },
  wealth: {
    name: { ko: '재물 그릇', en: 'Money' },
    about: { ko: '돈과 자원을 모으고 키우는 그릇', en: 'how you gather and grow resources' },
  },
  karma: {
    name: { ko: '스스로 채우는 자리', en: 'What you build yourself' },
    about: {
      ko: '타고나기보다 스스로 채워가는 영역',
      en: 'what you weren’t handed and make on your own',
    },
  },
  growth: {
    name: { ko: '성장 방향', en: 'Growth' },
    about: {
      ko: '평생에 걸쳐 자라나는 방향',
      en: 'the direction you grow toward over a lifetime',
    },
  },
  yinYang: {
    name: { ko: '음양 리듬', en: 'Outward and inward' },
    about: {
      ko: '발산과 수렴을 오가는 리듬',
      en: 'whether your energy goes out or turns in',
    },
  },
}

/** Everything that has a plain name, for the test that no new reading of the engine is forgotten. */
export const KNOWN_AREAS: readonly string[] = Object.keys(AREAS)

export const areaName = ({ key, category }: Pick<CrossRowOut, 'key' | 'category'>, lang: Lang) =>
  AREAS[key]?.name[lang] ?? category

export const TONES: Record<Tone, Bilingual> = {
  resonant: { ko: '둘 다 같은 얘길 해요', en: 'Both say the same' },
  complement: { ko: '다르지만 서로 도와요', en: 'Different, but they help each other' },
  tension: { ko: '서로 다른 두 결', en: 'They pull two ways' },
  neutral: { ko: '서로 상관없어요', en: 'Not related' },
}

/**
 * The first sentence says what is so, the others say why and what helps. A dot inside a number or a
 * bracket doesn't end a sentence.
 */
export function firstSentence(text: string): { first: string; rest: string } {
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const letter = text[i]
    if (letter === '(') depth++
    else if (letter === ')') depth = Math.max(0, depth - 1)
    else if (depth === 0 && '.!?'.includes(letter) && /^["'”’]?\s+\S/.test(text.slice(i + 1))) {
      const end = i + 1 + (/^["'”’]/.test(text.slice(i + 1)) ? 1 : 0)
      return { first: text.slice(0, end), rest: text.slice(end).trim() }
    }
  }
  return { first: text, rest: '' }
}

export interface Reading {
  key: string
  name: string
  about: string
  /** Null for the body: only saju speaks about it. */
  tone: Tone | null
  /** What saju and what the stars see, when the two can be put side by side. */
  sides: { saju: string; stars: string } | null
  says: string
  why: string
}

export interface Theme {
  key: string
  title: string
  about: string
  readings: Reading[]
}

function readingOf(row: CrossRowOut, lang: Lang): Reading {
  let { first, rest } = firstSentence(row.reason)
  // '… 가장 또렷한 기질은 이래요.' only announces the sentence after it.
  if (/이래요\.$/.test(first)) {
    const next = firstSentence(rest)
    first = `${first} ${next.first}`
    rest = next.rest
  }
  return {
    key: row.key,
    name: areaName(row, lang),
    about: AREAS[row.key]?.about[lang] ?? '',
    tone: row.tone,
    sides: row.left && row.right ? { saju: row.left, stars: row.right } : null,
    says: first,
    why: rest,
  }
}

export function themeFacts(
  rows: readonly CrossRowOut[],
  saju: ReportData['saju'],
  lang: Lang
): Theme[] {
  const themes = groupByTheme([...rows]).map(({ def, rows: own }) => ({
    key: def.key,
    title: def.title[lang],
    about: def.lead[lang],
    // The grouping hands back the very rows it was given.
    readings: own.map((row) => readingOf(row as CrossRowOut, lang)),
  }))
  const health = buildHealthCard(saju.fiveElements, saju.yongsin?.primary, lang)
  const def = THEME_DEFS.find(({ key }) => key === 'health')
  if (!themes.length || !health || !def) return themes
  // Its last sentence says that this is no diagnosis, so nothing here may be folded away.
  const body: Reading = {
    key: def.key,
    name: health.category,
    about: '',
    tone: null,
    sides: null,
    says: health.reason,
    why: '',
  }
  return [
    ...themes,
    { key: def.key, title: def.title[lang], about: def.lead[lang], readings: [body] },
  ]
}

/** On how many things the two systems agree, help each other, pull apart or have nothing in common. */
export function tallyFacts(rows: readonly CrossRowOut[]): { tone: Tone; count: number }[] {
  const { same, supportive, twoPulls, unrelated } = tallyCrossRows(rows)
  const all: { tone: Tone; count: number }[] = [
    { tone: 'resonant', count: same },
    { tone: 'complement', count: supportive },
    { tone: 'tension', count: twoPulls },
    { tone: 'neutral', count: unrelated },
  ]
  return all.filter(({ count }) => count > 0)
}
