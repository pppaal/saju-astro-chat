import React from 'react'
import fs from 'node:fs'
import { render } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: 'en' }),
}))

import { DayTier } from '@/components/calendar/tiers/DayTier'
import { dayShareHook } from '@/lib/share/shareHook'
import type { DestinyDay } from '@/types/calendar'

const base = JSON.parse(
  fs.readFileSync(process.cwd() + '/tests/fixtures/calendar/audit-day.json', 'utf-8')
) as unknown as DestinyDay

const TODAY_WORDS = /\b(today|tomorrow|tonight)\b|today['’]s/i

function flatDay(date: string, upcoming: Array<{ date: string; score: number }>): DestinyDay {
  return {
    ...base,
    date,
    score: 52,
    upcoming,
    dayTone: { band: 'mid', tone: 'mixed', tense: false, bright: false, flavor: 'flat', score: 52 },
  } as DestinyDay
}

function hookText(container: HTMLElement): string {
  const h = container.querySelector('[class*="novHook"]')
  const s = container.querySelector('[class*="novHookSub"]')
  return `${h?.textContent ?? ''} ${s?.textContent ?? ''}`
}

describe('DayTier hero hook follows the day it shows (ai-text-01/07/08)', () => {
  it('another flat day: the steady, date-neutral hook (no today words, no seesaw)', () => {
    for (let d = 1; d <= 28; d++) {
      const date = `2026-06-${String(d).padStart(2, '0')}`
      const day = flatDay(date, [])
      const { container, unmount } = render(
        <DayTier day={day} onRise={() => {}} sex="남" isToday={false} />
      )
      const want = dayShareHook({
        tone: 'mixed',
        flavor: 'flat',
        score: 52,
        seed: day.seed ?? 0,
        daySalt: d,
        ko: false,
        isToday: false,
      })
      const text = hookText(container)
      expect(text).toContain(want.headline)
      expect(text).not.toMatch(TODAY_WORDS)
      expect(text).not.toMatch(/seesaw|splits|swing/i)
      unmount()
    }
  })

  it('a caution day whose next day is lower never says tomorrow is better', () => {
    for (let d = 1; d <= 28; d++) {
      const date = `2026-06-${String(d).padStart(2, '0')}`
      const next = `2026-06-${String(d + 1).padStart(2, '0')}`
      const day = {
        ...base,
        date,
        score: 34,
        upcoming: [{ date: next, score: 20 }],
        dayTone: {
          band: 'low',
          tone: 'caution',
          tense: false,
          bright: false,
          flavor: 'flat',
          score: 34,
        },
      } as DestinyDay
      const { container, unmount } = render(<DayTier day={day} onRise={() => {}} sex="남" />)
      expect(hookText(container)).not.toMatch(/tomorrow genuinely reads better|again tomorrow/i)
      unmount()
    }
  })
})
