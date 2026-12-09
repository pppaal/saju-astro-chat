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
    expect(m.title).toBe('Fortune Calendar')
    expect(String(m.alternates?.canonical ?? '')).toMatch(/\/calendar$/)
  })

  it('the bare calendar URL stays indexable', () => {
    const m = birthPageMetadata('calendar', {}, 'en')
    expect(m.robots).not.toEqual({ index: false, follow: false })
    expect(m.title).toBe('Fortune Calendar')
  })

  it('a birth-query destiny URL is noindex too', () => {
    const m = birthPageMetadata('destiny', { date: '1995-03-10' }, 'en')
    expect(m.robots).toEqual({ index: false, follow: false })
    expect(String(m.alternates?.canonical ?? '')).toMatch(/\/destiny$/)
  })

  it('hasBirthQuery ignores blank values', () => {
    expect(hasBirthQuery({ date: '' })).toBe(false)
    expect(hasBirthQuery({ name: ['x'] })).toBe(true)
  })

  it('both pages export generateMetadata through the helper', () => {
    for (const p of ['src/app/calendar/page.tsx', 'src/app/destiny/page.tsx']) {
      const src = readFileSync(path.resolve(process.cwd(), p), 'utf8')
      expect(src).toMatch(/export async function generateMetadata/)
      expect(src).toMatch(/birthPageMetadata\(/)
    }
  })
})
