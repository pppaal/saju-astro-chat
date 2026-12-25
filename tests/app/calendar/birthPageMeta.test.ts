/**
 * 감사 ui-run-22 — /calendar?date=…&name=…&place=… 가 'index, follow',
 * 사이트 루트 canonical, 일반 사이트 제목으로 나갔다. 출생 쿼리 보기는 noindex,
 * canonical 은 맨 경로, 제목은 화면 이름.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect, vi } from 'vitest'

vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

import { birthPageMetadata, hasBirthQuery } from '@/app/calendar/birthPageMeta'

const BIRTH = { date: '1990-05-15', time: '14:30', name: 'Sample Visitor', place: 'Seoul' }

describe('calendar/destiny metadata (ui-run-22)', () => {
  it('a birth-query calendar URL is noindex with a calendar title and canonical', () => {
    const m = birthPageMetadata('calendar', BIRTH, 'en')
    expect(m.robots).toEqual({ index: false, follow: false })
    expect(m.title).toBe('Destiny Calendar by Birth Date, Free')
    expect(String(m.alternates?.canonical ?? '')).toMatch(/\/calendar$/)
  })

  it('the bare calendar URL stays indexable', () => {
    const m = birthPageMetadata('calendar', {}, 'en')
    expect(m.robots).not.toEqual({ index: false, follow: false })
    expect(m.title).toBe('Destiny Calendar by Birth Date, Free')
  })

  it('a birth-query destiny URL is noindex too', () => {
    const m = birthPageMetadata('destiny', { date: '1995-03-10' }, 'en')
    expect(m.robots).toEqual({ index: false, follow: false })
    expect(String(m.alternates?.canonical ?? '')).toMatch(/\/destiny$/)
  })

  // The free reading had no page data at all: it named the home page as the original, and an address with
  // somebody's birth date in it said "index, follow".
  it('the free reading names itself, and a view with birth details stays out of search', () => {
    const open = birthPageMetadata('report', {}, 'en')
    expect(open.title).toBe('Free Saju Reading: Korean Destiny by Birth Date')
    expect(String(open.alternates?.canonical ?? '')).toMatch(/\/integrated-report$/)
    expect(open.robots).not.toEqual({ index: false, follow: false })

    const own = birthPageMetadata('report', BIRTH, 'en')
    expect(own.robots).toEqual({ index: false, follow: false })
    expect(String(own.alternates?.canonical ?? '')).toMatch(/\/integrated-report$/)
    expect(JSON.stringify(own)).not.toMatch(/1990|Sample Visitor|Seoul/)
  })

  it('hasBirthQuery ignores blank values', () => {
    expect(hasBirthQuery({ date: '' })).toBe(false)
    expect(hasBirthQuery({ name: ['x'] })).toBe(true)
  })

  it('growth plan #2: the calendar description says take-it-easy days, no "together", no money/health promise', () => {
    const d = String(birthPageMetadata('calendar', {}, 'en').description ?? '')
    expect(d).toMatch(/take-it-easy days/)
    expect(d).not.toMatch(/together|money|health|wealth/i)
    // ko 짝은 EN-only 스위치로 지금은 나가지 않지만 같이 맞춰 둔다 — 소스에서 확인.
    const src = readFileSync(
      path.resolve(process.cwd(), 'src/app/calendar/birthPageMeta.ts'),
      'utf8'
    )
    const ko = src.slice(src.indexOf('calendar: {'), src.indexOf('destiny: {'))
    expect(ko).toMatch(/쉬어 갈 날/)
    expect(ko).not.toMatch(/함께|돈|건강/)
  })

  it('all three pages export generateMetadata through the helper', () => {
    for (const p of [
      'src/app/calendar/page.tsx',
      'src/app/destiny/page.tsx',
      'src/app/(main)/integrated-report/page.tsx',
    ]) {
      const src = readFileSync(path.resolve(process.cwd(), p), 'utf8')
      expect(src).toMatch(/export async function generateMetadata/)
      expect(src).toMatch(/birthPageMetadata\(/)
    }
  })
})
