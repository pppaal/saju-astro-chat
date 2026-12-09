/**
 * EN 캘린더 화면에 한글이 없어야 한다(캘린더 감사 ui-run-03 · ai-text-13).
 *
 * 실제 엔진(buildCalendar · assembleTiers, Swiss Ephemeris 는 tests/setup mock)으로 합성 인물
 * 넷(서울·뉴욕·LA·시카고 시간 미상)의 한 달을 EN 으로 조립해 MonthTier·DayTier 를 렌더하고,
 * 접힘(<details>)까지 포함한 모든 텍스트 노드에 한글이 없는지 본다. 예전엔 12운성 칩의 원어
 * (양·쇠·관대…), 응용격국 규칙 문장·이름, '(정인)' 십신 괄호, 월 칩 '庚子 · 편재', 교차 칩
 * '건록', 깊이 읽기 '천문성' 이 EN 화면에 샜다.
 */
import React from 'react'
import { render } from '@testing-library/react'
import { describe, it, expect, vi, beforeAll } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))

import { buildNatalContext } from '@/lib/calendar-engine/context/build'
import { buildCalendar } from '@/lib/calendar-engine'
import { getTwelveStagesForPillars } from '@/lib/saju/shinsal'
import { assembleTiers } from '@/app/calendar/assembleTiers'
import { MonthTier } from '@/components/calendar/tiers/MonthTier'
import { DayTier } from '@/components/calendar/tiers/DayTier'
import { translateSignalLabel } from '@/lib/calendar-engine/derivers/signalI18n'
import {
  shinsalEn,
  appliedPatternEn,
  twelveStageHanja,
} from '@/components/calendar/adapters/dayTierEnMaps'
import type { NatalContext } from '@/lib/calendar-engine/context/types'
import type { CalendarCell } from '@/lib/calendar-engine/types'

const HANGUL = /[가-힣ㄱ-ㆎ]/

const PEOPLE = [
  {
    birthDate: '1990-05-21',
    birthTime: '14:30',
    gender: 'female',
    latitude: 37.5665,
    longitude: 126.978,
    timeZone: 'Asia/Seoul',
  },
  {
    birthDate: '1992-03-14',
    birthTime: '08:30',
    gender: 'female',
    latitude: 40.7128,
    longitude: -74.006,
    timeZone: 'America/New_York',
  },
  {
    birthDate: '1995-03-10',
    birthTime: '09:15',
    gender: 'male',
    latitude: 34.05,
    longitude: -118.24,
    timeZone: 'America/Los_Angeles',
  },
  {
    birthDate: '1988-08-08',
    birthTime: '12:00',
    gender: 'male',
    latitude: 41.88,
    longitude: -87.63,
    timeZone: 'America/Chicago',
    birthTimeUnknown: true,
  },
] as const

let built: Array<{ natal: NatalContext; cells: CalendarCell[] }> = []

beforeAll(async () => {
  built = []
  for (const p of PEOPLE) {
    const natal = await buildNatalContext({ ...p } as never)
    ;(natal.saju as unknown as Record<string, unknown>).twelveStages = getTwelveStagesForPillars(
      natal.saju.pillars as never
    )
    const cells = await buildCalendar(
      natal,
      { start: '2026-12-01', end: '2026-12-31', granularity: 'day' },
      { includeEvidence: true }
    )
    built.push({ natal, cells })
  }
}, 240000)

function hangulLines(el: React.ReactElement): string[] {
  const { container, unmount } = render(el)
  const out: string[] = []
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  let n: Node | null
  while ((n = walker.nextNode())) {
    const t = (n.textContent ?? '').trim()
    if (HANGUL.test(t)) out.push(t)
  }
  unmount()
  return out
}

describe('EN calendar tiers — no Hangul', () => {
  it('month and day tiers (folds included) for four synthetic people', async () => {
    const leaks: string[] = []
    for (const { natal, cells } of built) {
      for (const day of [3, 11, 20]) {
        const iso = `2026-12-${String(day).padStart(2, '0')}`
        const out = await assembleTiers({
          natal,
          cells,
          lang: 'en',
          birthYear: natal.input.year,
          targetYear: 2026,
          targetMonth: 12,
          targetDay: day,
          targetDayIso: iso,
          sex: '여',
          birthDisplay: 'x',
          whoBirthLine: 'x',
          place: 'P',
          focusDayCell: cells.find((c) => c.datetime.startsWith(iso)) ?? null,
          now: new Date(`${iso}T12:00:00Z`),
          scope: 'month',
        })
        leaks.push(
          ...hangulLines(<MonthTier month={out.month} onDive={() => {}} onRise={() => {}} />),
          ...hangulLines(<DayTier day={out.day} onRise={() => {}} />)
        )
      }
    }
    expect([...new Set(leaks)]).toEqual([])
  }, 240000)
})

describe('EN label maps', () => {
  it('translateSignalLabel covers 12-stage names and canonical shinsal', () => {
    for (const ko of ['건록', '임관', '관대', '쇠', '천문성', '반안', '건록격']) {
      expect(translateSignalLabel(ko, 'en')).not.toMatch(HANGUL)
    }
    // 기존 치환은 그대로(표가 이긴다).
    expect(translateSignalLabel('공망', 'en')).toBe('void')
    expect(translateSignalLabel('정관 월지', 'en')).toBe('Direct Officer month branch')
  })

  it('shinsalEn falls back to the canonical EN name', () => {
    expect(shinsalEn('천문성')).toBe('Heavenly Gate Star')
  })

  it('appliedPatternEn resolves extractor ids and full signal ids', () => {
    expect(appliedPatternEn('saju.applied-pattern.jae-saeng-gwan.2026-12-03')?.name).toBe(
      'Wealth generates Officer'
    )
    for (const id of [
      'sanggwan-gyeon-gwan',
      'siksin-jesal',
      'gwan-in-sangsaeng',
      'jae-saeng-gwan',
      'in-saeng-bigeop',
      'bigeop-talchae',
      'gwan-sal-honjap',
      'hyo-sik-tal',
    ]) {
      expect(appliedPatternEn(id)).toBeDefined()
    }
    expect(twelveStageHanja('관대')).toBe('冠帶')
  })
})
