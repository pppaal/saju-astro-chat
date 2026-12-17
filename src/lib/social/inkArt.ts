// src/lib/social/inkArt.ts
//
// ink 카드에 무엇을 그리고(artFor) 어떤 종이에 찍을지(toneFor) — 결정론, 엔진 사실만.
// 그림 키는 LLM 문구에서 읽지 않는다: 일진(computeDayPillarIndices)·공휴일 표·타로 추첨(소재명)·
// 시리즈 슬러그·별자리 스포트라이트만 본다. 한 이미지에 동물은 최대 하나(두 띠가 나란히 있으면 궁합으로
// 읽힌다 — 오너 규칙).
//
//  artFor:  사주 = 일지의 띠(일간 오행 색) · 캘린더/궁합 = 일간 오행 표식 · 띠운세 = 소재명의 "X rising"
//           띠(일간 오행 색 — 그날의 띠는 절대 아님) · 타로 = 그 카드(역방향 포함) · 점성 = 스포트라이트
//           별자리의 전통 지배 행성(호출부가 하늘 사실을 주면 보름·그믐 = 달, 지·하지 = 동지 해) ·
//           시리즈 = 그 띠 하나(y2027 고정일 = 양, week12 한눈에 = 일간 오행 + 주간 띠).
//  toneFor: 그리드 리듬 — 바로 앞 타일과 같은 종이 X, 크림(day)은 연속 3칸 중 최대 2칸, 가능하면 3칸 위
//           (3열 그리드의 바로 윗칸)와도 다르게(avoid 로 더 피할 종이를 줄 수 있다). 공휴일엔 밤 종이 X.

import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { ANIMAL_ELEMENT, ANIMALS, type Animal } from './cardDesign/ink/art/zodiac'
import type { ArtKey, Tone } from './cardDesign/ink/layouts'
import {
  BRANCH_TABLE,
  STEM_TABLE,
  artKeyString,
  daysParam,
  defaultTone,
  oneAnimalTitle,
  parseArtKey,
} from './cardDesign/ink/params'
import type { Element, FieldKey } from './cardDesign/ink/tokens'
import type { InkCardParams } from './cardImageUrl'
import { allAnimalsPost, tarotArtKey } from './cardImageUrl'
import { holidayNameEn } from './holidays'
import { draftCategory, type SocialPostDraft } from './types'

/** 엔진 사실 — 그날의 일주 + 공휴일 (+ 호출부가 계산했을 때만 하늘 사건). */
export interface ArtFacts {
  stemIndex: number
  branchIndex: number
  holiday: boolean
  /**
   * 그날의 하늘 사건 — swisseph 는 소셜 크론에 번들되지 않아 지금은 호출부가 주지 않는다(없으면 행성).
   * 주면 점성 초안의 그림이 달(보름·그믐) 또는 동지·하지 해가 된다.
   */
  sky?: 'full_moon' | 'new_moon' | 'solstice' | null
}

export function artFactsFor(date: string): ArtFacts {
  const [y, m, d] = date.split('-').map(Number)
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(date)
  const { stemIndex, branchIndex } = ok
    ? computeDayPillarIndices(y, m, d)
    : { stemIndex: 0, branchIndex: 0 }
  return { stemIndex, branchIndex, holiday: ok && holidayNameEn(date) !== null }
}

export type ArtDraft = Pick<SocialPostDraft, 'category' | 'date' | 'series' | 'seriesSlug'> &
  Partial<Pick<SocialPostDraft, 'cardName' | 'isReversed'>>

const SLUG_ANIMAL: Record<string, Animal> = { sheep: 'goat' }

/** 엔진 slug / 영어 이름 → 그림 동물 (양 = sheep slug · Sheep/Goat 이름 모두 goat). */
export function animalOf(raw: string | undefined | null): Animal | null {
  const s = (raw ?? '').trim().toLowerCase()
  const a = SLUG_ANIMAL[s] ?? s
  return (ANIMALS as readonly string[]).includes(a) ? (a as Animal) : null
}

// 별자리 → 전통 지배 행성(천왕성·해왕성·명왕성 이전) + 서양 원소(공기 = 금속 회색).
const SIGN_RULER: Record<
  string,
  { planet: 'sun' | 'moon' | 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn'; el: Element }
> = {
  aries: { planet: 'mars', el: 'fire' },
  taurus: { planet: 'venus', el: 'earth' },
  gemini: { planet: 'mercury', el: 'metal' },
  cancer: { planet: 'moon', el: 'water' },
  leo: { planet: 'sun', el: 'fire' },
  virgo: { planet: 'mercury', el: 'earth' },
  libra: { planet: 'venus', el: 'metal' },
  scorpio: { planet: 'mars', el: 'water' },
  sagittarius: { planet: 'jupiter', el: 'fire' },
  capricorn: { planet: 'saturn', el: 'earth' },
  aquarius: { planet: 'saturn', el: 'metal' },
  pisces: { planet: 'jupiter', el: 'water' },
}

/** 이 초안의 그림 — 엔진 사실만으로(결정론). 동물은 최대 하나. */
export function artFor(d: ArtDraft, facts: ArtFacts = artFactsFor(d.date)): ArtKey {
  const stemEl = STEM_TABLE[facts.stemIndex]?.el ?? 'earth'
  const branch = BRANCH_TABLE[facts.branchIndex] ?? BRANCH_TABLE[0]
  const name = d.cardName ?? ''
  const cat = draftCategory(d as SocialPostDraft)

  if (cat === 'tarot') {
    const key = tarotArtKey(name, d.isReversed)
    const parsed = key ? parseArtKey(key) : null
    return parsed && parsed !== 'pillars' ? parsed : { kind: 'moon' }
  }
  if (d.series === 'y2027' || d.series === 'week12') {
    const animal = animalOf(d.seriesSlug)
    if (animal) return { kind: 'animal', animal, element: ANIMAL_ELEMENT[animal] }
    // 고정 소재 날(입춘·설): 2027 = 丁未, 불의 양 한 마리.
    if (d.series === 'y2027') return { kind: 'animal', animal: 'goat', element: 'fire' }
    // week12 한눈에(12띠): 동물 대신 그날 일간의 오행 + 주간 띠.
    return { kind: 'element', element: stemEl }
  }
  switch (cat) {
    case 'saju':
      return { kind: 'animal', animal: branch.animal, element: stemEl }
    case 'zodiac': {
      // 소재명의 "X rising" — 그날 가장 잘 풀리는 띠. 그날의 띠(일지)를 그리면 두 띠 짝이 된다.
      const m = /^\s*([A-Za-z]+) rising\b/.exec(name)
      const animal = animalOf(m?.[1])
      return animal
        ? { kind: 'animal', animal, element: stemEl }
        : { kind: 'element', element: stemEl }
    }
    case 'astrology': {
      if (facts.sky === 'full_moon' || facts.sky === 'new_moon') return { kind: 'moon' }
      if (facts.sky === 'solstice') return { kind: 'solstice' }
      const m = /spotlight:\s*([A-Za-z]+)/i.exec(name)
      const ruler = SIGN_RULER[(m?.[1] ?? '').toLowerCase()]
      return ruler
        ? { kind: 'planet', planet: ruler.planet, element: ruler.el }
        : { kind: 'planet', planet: 'sun' }
    }
    case 'calendar':
    case 'compatibility':
    default:
      return { kind: 'element', element: stemEl }
  }
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function utcNoon(date: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const t = new Date(`${date}T12:00:00Z`)
  return Number.isNaN(t.getTime()) ? null : t
}

/** 마스트헤드 날짜 라벨 — "Wed · Dec 16" (초안 날짜 문자열에서만, 시계 X). */
export function dateLabelOf(date: string): string | undefined {
  const t = utcNoon(date)
  return t ? `${WD[t.getUTCDay()]} · ${MON[t.getUTCMonth()]} ${t.getUTCDate()}` : undefined
}

/** date 부터 7일의 주간 띠 파라미터 — 엔진 일주(시계 X). */
export function weekDaysParam(date: string): string | undefined {
  const t0 = utcNoon(date)
  if (!t0) return undefined
  const days = []
  for (let i = 0; i < 7; i++) {
    const t = new Date(t0.getTime() + i * 86_400_000)
    const { stemIndex, branchIndex } = computeDayPillarIndices(
      t.getUTCFullYear(),
      t.getUTCMonth() + 1,
      t.getUTCDate()
    )
    days.push({
      wd: WD[t.getUTCDay()],
      date: String(t.getUTCDate()),
      stem: STEM_TABLE[stemIndex].ch,
      branch: BRANCH_TABLE[branchIndex].ch,
    })
  }
  return daysParam(days)
}

/**
 * 초안 카드 URL 의 ink 파라미터 — 그림 + (사주·캘린더) 일주 블록 + (week12 한눈에) 주간 띠 + 날짜 라벨
 * + (모든 띠 글) za=all.
 * 종이(tone)는 싣지 않는다: 발행 직전 그날의 리듬으로 정해진 draft.tone 을 발행 입력이 얹는다.
 */
export function inkParamsForDraft(
  d: ArtDraft,
  facts: ArtFacts = artFactsFor(d.date)
): InkCardParams {
  const art = artFor(d, facts)
  const out: InkCardParams = { art: artKeyString(art) }
  const cat = draftCategory(d as SocialPostDraft)
  if (!d.series && (cat === 'saju' || cat === 'calendar')) {
    out.pillar = `${STEM_TABLE[facts.stemIndex].ch}${BRANCH_TABLE[facts.branchIndex].ch}`
  }
  if (d.series === 'week12' && (d.seriesSlug ?? 'all') === 'all') {
    const days = weekDaysParam(d.date)
    if (days) out.days = days
  }
  const dl = dateLabelOf(d.date)
  if (dl) out.dateLabel = dl
  if (allAnimalsPost(d)) out.animals = 'all'
  return out
}

/**
 * 새 초안의 카드 필드 — 카드 제목(띠운세는 주의 띠를 뺀 한 마리), ink 파라미터, 첫 종이(공휴일이면 밤 X).
 * 비주얼 크론(assignDayTones)이 그날 실제 그리드 순서로 종이를 다시 정한다.
 */
export function draftCardFields(d: ArtDraft): { title: string; ink: InkCardParams; tone: Tone } {
  const facts = artFactsFor(d.date)
  return {
    title: oneAnimalTitle(d.cardName ?? '', draftCategory(d as SocialPostDraft)),
    ink: inkParamsForDraft(d, facts),
    tone: toneFor({ art: artFor(d, facts), holiday: facts.holiday }, []),
  }
}

/* ===================== 종이 리듬 ===================== */

const ALL_TONES: readonly Tone[] = ['day', 'night', 'wood', 'fire', 'water', 'earth']

/** 금(金)의 흰색 = 크림 종이 그 자체(색지 없음). */
const fieldOf = (el: Element): FieldKey | null => (el === 'metal' ? null : el)

/** 그림이 좋아하는 종이 순서. */
export function preferredTones(art: ArtKey | 'pillars'): Tone[] {
  if (art === 'pillars') return ['day', 'night']
  const field = art.kind === 'animal' || art.kind === 'element' ? fieldOf(art.element) : null
  const out: Tone[] =
    art.kind === 'tarot' || art.kind === 'moon' || art.kind === 'planet' || art.kind === 'solstice'
      ? ['night', 'day']
      : art.kind === 'animal'
        ? ['day', ...(field ? [field] : []), 'night']
        : art.kind === 'element'
          ? [...(field ? [field] : []), 'day', 'night']
          : ['day', 'night']
  return out
}

/**
 * 다음 그리드 타일의 종이. recent = 이미 피드에 나간 타일의 종이(최근이 앞).
 * 규칙(순서대로 완화): ① 바로 앞 타일과 다르게 ② 크림은 연속 3칸 중 최대 2 ③ (avoid 를 주면) 그 종이도
 * 피하기 ④ 3칸 위 타일과도 다르게, 먼저 그림이 좋아하는 종이에서, 없으면 모든 종이에서. 공휴일엔 밤 종이 제외.
 * avoid 는 "앞 타일이 바뀔 수도 있는" 경우용 — 예: 캐러셀이 실패하면 단일 카드가 릴스 바로 뒤에 선다.
 */
export function toneFor(
  slot: { art: ArtKey | 'pillars'; holiday?: boolean },
  recent: readonly Tone[],
  avoid: readonly Tone[] = []
): Tone {
  const noNight = (t: Tone) => !(slot.holiday && t === 'night')
  const pref = preferredTones(slot.art).filter(noNight)
  const field =
    slot.art !== 'pillars' && (slot.art.kind === 'animal' || slot.art.kind === 'element')
      ? fieldOf(slot.art.element)
      : null
  const all = [...(field ? [field] : []), ...ALL_TONES.filter((t) => t !== field)].filter(noNight)
  const notPrev = (t: Tone) => t !== recent[0]
  const creamOk = (t: Tone) => !(t === 'day' && recent[0] === 'day' && recent[1] === 'day')
  const notAbove = (t: Tone) => t !== recent[2]
  const free = (t: Tone) => !avoid.includes(t)
  const passes: Array<[readonly Tone[], (t: Tone) => boolean]> = [
    ...(avoid.length > 0
      ? ([
          [pref, (t) => notPrev(t) && creamOk(t) && free(t) && notAbove(t)],
          [pref, (t) => notPrev(t) && creamOk(t) && free(t)],
          [all, (t) => notPrev(t) && creamOk(t) && free(t) && notAbove(t)],
          [all, (t) => notPrev(t) && creamOk(t) && free(t)],
        ] as Array<[readonly Tone[], (t: Tone) => boolean]>)
      : []),
    [pref, (t) => notPrev(t) && creamOk(t) && notAbove(t)],
    [pref, (t) => notPrev(t) && creamOk(t)],
    [all, (t) => notPrev(t) && creamOk(t) && notAbove(t)],
    [all, (t) => notPrev(t) && creamOk(t)],
    [all, notPrev],
  ]
  for (const [list, ok] of passes) {
    const hit = list.find(ok)
    if (hit) return hit
  }
  return pref[0] ?? 'day'
}

/** 저장된 초안의 종이 — draft.tone, 없으면 그림의 기본 종이(레거시 카드는 어두운 = night 로 본다). */
export function draftTone(d: SocialPostDraft, legacy = false): Tone {
  if (legacy) return 'night'
  if (d.tone) return d.tone
  return defaultTone(artFor(d))
}
