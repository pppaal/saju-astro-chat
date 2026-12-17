// inkArt — 초안에 무엇을 그리고(artFor) 어느 종이에 찍을지(toneFor) — 엔진 사실만, 결정론.
// 2026-12-16 = 甲子(Wood Rat), 2026-12-21 = 己巳(Earth Snake), 2026-12-25 = 癸酉 + Christmas Day(공휴일).
import { describe, it, expect } from 'vitest'
import {
  animalOf,
  artFactsFor,
  artFor,
  dateLabelOf,
  draftCardFields,
  draftTone,
  inkParamsForDraft,
  preferredTones,
  toneFor,
  weekDaysParam,
  type ArtDraft,
  type ArtFacts,
} from '@/lib/social/inkArt'
import { parseDays, parseArtKey } from '@/lib/social/cardDesign/ink/params'
import type { ArtKey, Tone } from '@/lib/social/cardDesign/ink/layouts'
import type { SocialPostDraft } from '@/lib/social/types'

const d = (over: Partial<ArtDraft>): ArtDraft => ({ category: 'saju', date: '2026-12-16', ...over })
const facts = (
  stemIndex: number,
  branchIndex: number,
  extra: Partial<ArtFacts> = {}
): ArtFacts => ({
  stemIndex,
  branchIndex,
  holiday: false,
  ...extra,
})

/** 그림에 동물이 몇 마리인가(항상 0 또는 1). */
const animals = (a: ArtKey) => (a.kind === 'animal' ? 1 : 0)

describe('artFactsFor — 엔진 일주 + 공휴일 표', () => {
  it('일주는 엔진(computeDayPillarIndices), 공휴일은 holidays 표', () => {
    expect(artFactsFor('2026-12-16')).toEqual({ stemIndex: 0, branchIndex: 0, holiday: false })
    expect(artFactsFor('2026-12-25')).toEqual({ stemIndex: 9, branchIndex: 9, holiday: true })
  })

  it('형식이 틀린 날짜도 throw 없이(甲子, 공휴일 아님)', () => {
    expect(artFactsFor('not-a-date')).toEqual({ stemIndex: 0, branchIndex: 0, holiday: false })
  })
})

describe('artFor — 카테고리별 그림', () => {
  it('사주 = 일지의 띠, 일간 오행 색', () => {
    expect(artFor(d({ category: 'saju' }))).toEqual({
      kind: 'animal',
      animal: 'rat',
      element: 'wood',
    })
    expect(artFor(d({ category: 'saju', date: '2026-12-21' }))).toEqual({
      kind: 'animal',
      animal: 'snake',
      element: 'earth',
    })
  })

  it('캘린더·궁합 = 일간 오행 표식(동물 없음)', () => {
    expect(artFor(d({ category: 'calendar' }))).toEqual({ kind: 'element', element: 'wood' })
    expect(artFor(d({ category: 'compatibility', date: '2026-12-25' }))).toEqual({
      kind: 'element',
      element: 'water',
    })
  })

  it('띠운세 = 소재명의 "X rising" 띠 하나 — 주의 띠·그날의 띠는 절대 안 그린다', () => {
    const a = artFor(
      d({ category: 'zodiac', cardName: 'Ox rising · Tiger caution (Wood day)' }),
      facts(0, 0)
    )
    expect(a).toEqual({ kind: 'animal', animal: 'ox', element: 'wood' })
    // 양 = 엔진 slug sheep, 이름은 Goat/Sheep 둘 다
    expect(
      artFor(d({ category: 'zodiac', cardName: 'Goat rising (Fire day)' }), facts(2, 6))
    ).toEqual({
      kind: 'animal',
      animal: 'goat',
      element: 'fire',
    })
    expect(
      artFor(
        d({ category: 'zodiac', cardName: 'Sheep rising · Rat caution (Fire day)' }),
        facts(3, 6)
      )
    ).toMatchObject({ animal: 'goat' })
  })

  it('띠운세인데 rising 이 없으면 오행 표식 — 그날의 띠(일지)로 대신하지 않는다', () => {
    const a = artFor(d({ category: 'zodiac', cardName: 'A quiet day' }), facts(0, 0))
    expect(a).toEqual({ kind: 'element', element: 'wood' })
  })

  it('공휴일 띠운세(caution 없는 제목)도 그 띠 하나', () => {
    const a = artFor(
      d({ category: 'zodiac', date: '2026-12-25', cardName: 'Dragon rising (Water day)' })
    )
    expect(a).toEqual({ kind: 'animal', animal: 'dragon', element: 'water' })
  })

  it('타로 = 그 카드(정·역방향), 이름이 덱에 없으면 달', () => {
    expect(artFor(d({ category: 'tarot', cardName: 'The Star (upright)' }))).toEqual({
      kind: 'tarot',
      id: 17,
      reversed: false,
    })
    expect(artFor(d({ category: 'tarot', cardName: 'The Star (reversed)' }))).toEqual({
      kind: 'tarot',
      id: 17,
      reversed: true,
    })
    // isReversed 필드만 있어도 역방향
    expect(artFor(d({ category: 'tarot', cardName: 'The Fool', isReversed: true }))).toEqual({
      kind: 'tarot',
      id: 0,
      reversed: true,
    })
    expect(artFor(d({ category: 'tarot', cardName: 'Three of Cups (upright)' }))).toMatchObject({
      kind: 'tarot',
      reversed: false,
    })
    expect(artFor(d({ category: 'tarot', cardName: 'Unknown card' }))).toEqual({ kind: 'moon' })
  })

  it('점성 = 스포트라이트 별자리의 전통 지배 행성(서양 원소 색), 모르면 해', () => {
    expect(artFor(d({ category: 'astrology', cardName: 'Sign spotlight: Leo' }))).toEqual({
      kind: 'planet',
      planet: 'sun',
      element: 'fire',
    })
    expect(artFor(d({ category: 'astrology', cardName: 'Sign spotlight: Scorpio' }))).toEqual({
      kind: 'planet',
      planet: 'mars',
      element: 'water',
    })
    expect(artFor(d({ category: 'astrology', cardName: 'Sign spotlight: Aquarius' }))).toEqual({
      kind: 'planet',
      planet: 'saturn',
      element: 'metal',
    })
    expect(artFor(d({ category: 'astrology', cardName: 'Something else' }))).toEqual({
      kind: 'planet',
      planet: 'sun',
    })
  })

  it('점성 + 하늘 사실(호출부 계산) = 달 · 동지 해', () => {
    const astro = d({ category: 'astrology', cardName: 'Sign spotlight: Leo' })
    expect(artFor(astro, facts(0, 0, { sky: 'full_moon' }))).toEqual({ kind: 'moon' })
    expect(artFor(astro, facts(0, 0, { sky: 'new_moon' }))).toEqual({ kind: 'moon' })
    expect(artFor(astro, facts(0, 0, { sky: 'solstice' }))).toEqual({ kind: 'solstice' })
  })

  it('시리즈 = 그 띠 하나(자기 오행), y2027 고정일 = 불의 양, week12 한눈에 = 일간 오행', () => {
    expect(
      artFor(d({ category: 'zodiac', series: 'week12', seriesSlug: 'tiger' }), facts(5, 1))
    ).toEqual({ kind: 'animal', animal: 'tiger', element: 'wood' })
    expect(artFor(d({ category: 'zodiac', series: 'y2027', seriesSlug: 'sheep' }))).toEqual({
      kind: 'animal',
      animal: 'goat',
      element: 'earth',
    })
    expect(artFor(d({ category: 'zodiac', series: 'y2027', seriesSlug: 'all' }))).toEqual({
      kind: 'animal',
      animal: 'goat',
      element: 'fire',
    })
    expect(
      artFor(d({ category: 'zodiac', series: 'week12', seriesSlug: 'all' }), facts(2, 6))
    ).toEqual({
      kind: 'element',
      element: 'fire',
    })
  })

  it('어떤 초안·날짜에도 동물은 최대 한 마리(그림 키 하나 = 동물 0|1)', () => {
    const cats = ['saju', 'calendar', 'zodiac', 'tarot', 'astrology', 'compatibility'] as const
    const names = [
      'Ox rising · Tiger caution (Wood day)',
      'Rat rising · Horse caution',
      'The Lovers (upright)',
      'Sign spotlight: Gemini',
      '',
    ]
    for (let day = 1; day <= 31; day++) {
      const date = `2026-12-${String(day).padStart(2, '0')}`
      for (const category of cats) {
        for (const cardName of names) {
          const a = artFor({ category, date, cardName })
          expect(animals(a)).toBeLessThanOrEqual(1)
          // 문자열로도 한 마리(라우트가 받는 a 는 한 키)
          expect(parseArtKey(inkParamsForDraft({ category, date, cardName }).art)).toEqual(a)
        }
      }
    }
  })
})

describe('inkParamsForDraft · dateLabelOf · weekDaysParam', () => {
  it('사주·캘린더(시리즈 아님) = 일주 블록 + 날짜 라벨, 종이는 싣지 않는다', () => {
    expect(inkParamsForDraft(d({ category: 'saju' }))).toEqual({
      art: 'animal:rat:wood',
      pillar: '甲子',
      dateLabel: 'Wed · Dec 16',
    })
    expect(inkParamsForDraft(d({ category: 'calendar', date: '2026-12-21' }))).toEqual({
      art: 'el:earth',
      pillar: '己巳',
      dateLabel: 'Mon · Dec 21',
    })
    expect(inkParamsForDraft(d({ category: 'tarot', cardName: 'The Star (reversed)' }))).toEqual({
      art: 'tarot:17r',
      dateLabel: 'Wed · Dec 16',
    })
  })

  it('week12 한눈에 = 7일 주간 띠(엔진 일주), 띠별 week12 는 띠 없음', () => {
    const all = inkParamsForDraft(d({ category: 'zodiac', series: 'week12', seriesSlug: 'all' }))
    const days = parseDays(all.days)!
    expect(days).toHaveLength(7)
    expect(days[0]).toMatchObject({ wd: 'Wed', date: '16', stem: '甲', branch: '子' })
    expect(days[5]).toMatchObject({ wd: 'Mon', date: '21', stem: '己', branch: '巳' })
    expect(all.pillar).toBeUndefined()
    const one = inkParamsForDraft(d({ category: 'zodiac', series: 'week12', seriesSlug: 'ox' }))
    expect(one.days).toBeUndefined()
    expect(one.art).toBe('animal:ox:earth')
  })

  it('월말·연말을 넘어가는 주간 띠, 잘못된 날짜는 undefined', () => {
    const days = parseDays(weekDaysParam('2026-12-28'))!
    expect(days.map((x) => x.date)).toEqual(['28', '29', '30', '31', '1', '2', '3'])
    expect(weekDaysParam('2026-13-01')).toBeUndefined()
    expect(dateLabelOf('2027-01-01')).toBe('Fri · Jan 1')
    expect(dateLabelOf('garbage')).toBeUndefined()
  })

  it('animalOf — 엔진 slug(sheep)·영어 이름, 모르면 null', () => {
    expect(animalOf('sheep')).toBe('goat')
    expect(animalOf(' Goat ')).toBe('goat')
    expect(animalOf('Dragon')).toBe('dragon')
    expect(animalOf('cat')).toBeNull()
    expect(animalOf(undefined)).toBeNull()
  })
})

describe('draftCardFields — 새 초안의 카드 필드', () => {
  it('띠운세 제목은 주의 띠를 뺀 한 마리, 그림 키와 첫 종이', () => {
    const f = draftCardFields(
      d({ category: 'zodiac', cardName: 'Ox rising · Tiger caution (Wood day)' })
    )
    expect(f.title).toBe('Ox rising (Wood day)')
    expect(f.ink.art).toBe('animal:ox:wood')
    expect(['day', 'wood', 'night']).toContain(f.tone)
  })

  it('공휴일 초안의 첫 종이는 밤이 아니다(타로도)', () => {
    const f = draftCardFields(
      d({ category: 'tarot', date: '2026-12-25', cardName: 'The Moon (upright)' })
    )
    expect(f.tone).not.toBe('night')
    expect(f.ink.art).toBe('tarot:18')
  })

  it('다른 카테고리 제목은 그대로', () => {
    expect(draftCardFields(d({ category: 'saju', cardName: 'Wood-Rat day (甲子)' })).title).toBe(
      'Wood-Rat day (甲子)'
    )
  })
})

describe('toneFor — 그리드 리듬', () => {
  const rat: ArtKey = { kind: 'animal', animal: 'rat', element: 'wood' }
  const star: ArtKey = { kind: 'tarot', id: 17, reversed: false }
  const metal: ArtKey = { kind: 'element', element: 'metal' }

  it('그림이 좋아하는 종이 순서', () => {
    expect(preferredTones(rat)).toEqual(['day', 'wood', 'night'])
    expect(preferredTones(star)).toEqual(['night', 'day'])
    expect(preferredTones({ kind: 'element', element: 'fire' })).toEqual(['fire', 'day', 'night'])
    // 금 = 크림 종이 그 자체(색지 없음)
    expect(preferredTones(metal)).toEqual(['day', 'night'])
    expect(preferredTones('pillars')).toEqual(['day', 'night'])
  })

  it('기록 없음 ⇒ 첫 선호', () => {
    expect(toneFor({ art: rat }, [])).toBe('day')
    expect(toneFor({ art: star }, [])).toBe('night')
  })

  it('바로 앞 타일과 같은 종이 X', () => {
    expect(toneFor({ art: star }, ['night'])).toBe('day')
    expect(toneFor({ art: rat }, ['day'])).toBe('wood')
  })

  it('크림은 연속 3칸 중 최대 2', () => {
    // 앞 두 칸이 크림 ⇒ 크림 불가 — 금(크림 선호)도 다른 종이로
    expect(toneFor({ art: metal }, ['day', 'day'])).not.toBe('day')
    expect(toneFor({ art: rat }, ['night', 'day'])).toBe('day') // 2/3 까지는 허용
  })

  it('가능하면 3칸 위(3열 그리드의 바로 윗칸)와도 다르게', () => {
    // 쥐: day 는 앞 칸과 같고, wood 는 윗칸과 같다 ⇒ night
    expect(toneFor({ art: rat }, ['day', 'fire', 'wood'])).toBe('night')
  })

  it('avoid — 그 종이도 피한다(앞 타일·크림 규칙이 먼저), 다른 길이 없으면 풀어 준다', () => {
    // 쥐: day 는 앞 칸, wood 는 avoid ⇒ night
    expect(toneFor({ art: rat }, ['day'], ['wood'])).toBe('night')
    // 타로: night(avoid)·day(앞 칸) 다음은 색지
    expect(['wood', 'fire', 'water', 'earth']).toContain(toneFor({ art: star }, ['day'], ['night']))
    // avoid 가 없으면 예전 그대로
    expect(toneFor({ art: rat }, ['day'], [])).toBe(toneFor({ art: rat }, ['day']))
    // 모든 종이를 피하라고 해도 앞 타일과는 다르게(풀어 준다)
    const all: Tone[] = ['day', 'night', 'wood', 'fire', 'water', 'earth']
    expect(toneFor({ art: rat }, ['day'], all)).not.toBe('day')
  })

  it('공휴일엔 밤 종이 없음(타로·하늘도) — 다른 규칙은 그대로', () => {
    expect(toneFor({ art: star, holiday: true }, [])).toBe('day')
    expect(toneFor({ art: star, holiday: true }, ['day'])).not.toBe('night')
    expect(toneFor({ art: star, holiday: true }, ['day'])).not.toBe('day')
    for (const recent of [[], ['day'], ['day', 'day'], ['wood', 'day', 'fire']] as Tone[][]) {
      expect(toneFor({ art: rat, holiday: true }, recent)).not.toBe('night')
    }
  })

  it('긴 시퀀스 — 이웃 타일은 항상 다르고, 크림은 연속 3칸 중 최대 2', () => {
    const arts: ArtKey[] = [
      rat,
      star,
      metal,
      { kind: 'animal', animal: 'horse', element: 'fire' },
      { kind: 'planet', planet: 'venus', element: 'metal' },
      { kind: 'element', element: 'water' },
      { kind: 'moon' },
      { kind: 'animal', animal: 'ox', element: 'metal' },
    ]
    const seq: Tone[] = []
    for (let i = 0; i < 60; i++) {
      const recent = [...seq].reverse()
      seq.push(toneFor({ art: arts[i % arts.length], holiday: i % 7 === 0 }, recent))
    }
    for (let i = 1; i < seq.length; i++) expect(seq[i], `tile ${i}`).not.toBe(seq[i - 1])
    for (let i = 2; i < seq.length; i++) {
      const cream = [seq[i - 2], seq[i - 1], seq[i]].filter((t) => t === 'day').length
      expect(cream, `tiles ${i - 2}..${i}`).toBeLessThanOrEqual(2)
    }
  })
})

describe('draftTone — 저장된 초안의 종이', () => {
  const base = { id: 'x', category: 'tarot', date: '2026-12-16', cardName: 'The Star (upright)' }
  it('tone 있으면 그것, 없으면 그림의 기본 종이, 레거시 카드는 night', () => {
    expect(draftTone({ ...base, tone: 'fire' } as unknown as SocialPostDraft)).toBe('fire')
    expect(draftTone(base as unknown as SocialPostDraft)).toBe('night')
    expect(draftTone({ ...base, category: 'saju' } as unknown as SocialPostDraft)).toBe('day')
    expect(draftTone({ ...base, tone: 'day' } as unknown as SocialPostDraft, true)).toBe('night')
  })
})
