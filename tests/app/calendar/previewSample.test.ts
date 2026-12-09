/**
 * 감사 ui-run-18 — '1995 sample'(/calendar/preview)이 2026년 6월 고정
 * ('Zoom in to today, June 15'), EN 화면 장소 '서울', 예시 표시 없음.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  previewTarget,
  samplePlace,
  sampleWhoLine,
  sampleNote,
} from '@/app/calendar/preview/sample'

const HANGUL = /[가-힣]/

describe('calendar preview sample (ui-run-18)', () => {
  it('builds the month of today in the sample birthplace, not a fixed June', () => {
    // 2026-12-09 15:30Z = 2026-12-10 00:30 KST
    const t = previewTarget(new Date('2026-12-09T15:30:00Z'))
    expect(t).toMatchObject({ year: 2026, month: 12, day: 10, iso: '2026-12-10' })
    expect(t.nextMonth).toBeNull()
    const late = previewTarget(new Date('2026-12-28T03:00:00Z'))
    expect(late.nextMonth).toEqual({ year: 2027, month: 1 })
  })

  it('labels the place and the sample in the viewer language', () => {
    expect(samplePlace('en')).toBe('Seoul')
    expect(sampleWhoLine('en')).toMatch(/^Sample · /)
    expect(sampleWhoLine('en')).not.toMatch(HANGUL)
    expect(sampleNote('en')).toMatch(/sample chart/i)
    expect(sampleNote('en')).not.toMatch(HANGUL)
    expect(samplePlace('ko')).toBe('서울')
    expect(sampleWhoLine('ko')).toMatch(/^예시 · /)
  })

  it('the preview page no longer hardcodes June 2026 or the Korean place', () => {
    const src = readFileSync(
      path.resolve(process.cwd(), 'src/app/calendar/preview/page.tsx'),
      'utf8'
    )
    expect(src).not.toMatch(/TARGET_MONTH = 6\b/)
    expect(src).not.toMatch(/place: '서울'/)
    expect(src).toMatch(/previewTarget\(now\)/)
  })
})
