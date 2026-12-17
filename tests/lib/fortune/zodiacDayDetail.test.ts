/**
 * 띠 운세 상세의 쉬운 설명(사이트 점검 FX-09) — 엔진 사실만, 용어 없이.
 *
 * 2026-12-17 = 乙丑日(음의 나무 · 소의 날). 소(丑) 기준: 子丑 육합 → 쥐 5등급, 巳酉丑 삼합 → 뱀 · 닭 5등급,
 * 丑未 충 → 양, 丑午 해 → 말.
 */
import { describe, it, expect } from 'vitest'
import {
  computeZodiacDayDetail,
  plainDayName,
  relationWhy,
  shortDayLabel,
} from '@/lib/fortune/zodiacDayDetail'
import {
  computeAllZodiacDaily,
  computeZodiacDailyForDate,
  getAnimalBySlug,
  ZODIAC_ANIMALS,
} from '@/lib/fortune/zodiacDaily'

const DAY = { y: 2026, m: 12, d: 17 }
const JARGON = /\b(yukhap|samhap|chung|xing|hai|pa|bogeum|bihwa|day[- ]pillar)\b/i
const HANJA = /[\u4e00-\u9fff]/

describe('오늘을 쉬운 말로', () => {
  it('乙丑 → Yin Wood Ox', () => {
    const p = plainDayName(DAY)
    expect(p.hanja).toBe('乙丑')
    expect(p.name.en).toBe('Yin Wood Ox')
    expect(p.dayAnimal.slug).toBe('ox')
  })

  it('짧은 날짜 이름표', () => {
    expect(shortDayLabel(DAY)).toEqual({ en: 'Thu, Dec 17', ko: '12월 17일(목)' })
  })
})

describe('상세 — 말(午)의 12월 17일', () => {
  const horse = getAnimalBySlug('horse')!
  const detail = computeZodiacDayDetail(horse, DAY)

  it('왜: 소가 말을 은근히 방해(해) — 용어 없이', () => {
    expect(computeZodiacDailyForDate(horse, DAY).relation).toBe('hai')
    expect(detail.why.en).toContain('Today is an Ox day.')
    expect(detail.why.en).toMatch(/quietly works against the Horse/)
    expect(detail.why.en).not.toMatch(JARGON)
  })

  it('오행: 소=흙, 말=불 — 불이 흙을 살린다', () => {
    expect(detail.elements.en).toMatch(/Ox is an Earth sign and the Horse is a Fire sign/)
    expect(detail.elements.en).toMatch(/Fire feeds Earth/)
  })

  it('이번 주 7일 — 첫날이 오늘, 등급은 엔진과 같다', () => {
    expect(detail.week).toHaveLength(7)
    expect(detail.week[0].date).toBe('2026-12-17')
    expect(detail.week[6].date).toBe('2026-12-23')
    for (const w of detail.week) {
      const [y, m, d] = w.date.split('-').map(Number)
      expect(w.grade).toBe(computeZodiacDailyForDate(horse, { y, m, d }).grade)
    }
  })

  it('다음 좋은 날은 내일 이후의 첫 4등급 이상', () => {
    const expected = detail.week.slice(1).find((w) => w.grade >= 4) ?? null
    expect(detail.nextStrong).toEqual(expected)
  })

  it('오늘 잘 맞는 띠 = 오늘 5등급인 다른 띠 (쥐 · 뱀 · 닭)', () => {
    expect(detail.inSync.map((a) => a.slug).sort()).toEqual(['rat', 'rooster', 'snake'])
  })
})

describe('전수 — 60일 × 12띠: 쉬운 말, 용어 · 한자 없음(영어)', () => {
  it('모든 조합에서 why · elements 가 비어 있지 않고 용어가 없다', () => {
    for (let i = 0; i < 60; i++) {
      const t = new Date(Date.UTC(2026, 0, 1 + i))
      const ymd = { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }
      for (const a of ZODIAC_ANIMALS) {
        const det = computeZodiacDayDetail(a, ymd)
        for (const s of [det.why.en, det.elements.en]) {
          expect(s.length).toBeGreaterThan(30)
          expect(s).not.toMatch(JARGON)
          expect(s).not.toMatch(HANJA)
        }
        expect(det.why.ko.length).toBeGreaterThan(10)
        expect(det.elements.ko.length).toBeGreaterThan(10)
        expect(det.inSync.every((x) => x.slug !== a.slug)).toBe(true)
        expect(det.why.en).not.toMatch(/\ba [AEIOU]/)
        expect(det.elements.en).not.toMatch(/\ba [AEIOU]/)
      }
    }
  })

  it('운세 본문(영어)에도 로마자 용어가 없다', () => {
    for (let i = 0; i < 60; i++) {
      const now = new Date(Date.UTC(2026, 0, 1 + i, 17))
      for (const f of computeAllZodiacDaily(now, 'America/New_York')) {
        expect(f.message.en).not.toMatch(JARGON)
        expect(f.advice.en).not.toMatch(JARGON)
      }
    }
  })

  it('삼합 설명은 세 번째 띠 이름까지 말한다', () => {
    const snake = getAnimalBySlug('snake')!
    const ox = getAnimalBySlug('ox')!
    const why = relationWhy('samhap', ox, snake)
    expect(why.en).toMatch(/Ox, the Snake and the Rooster/)
  })
})
