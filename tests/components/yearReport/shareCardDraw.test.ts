/**
 * 공유 카드(1080×1920 캔버스) — 가짜 2D 컨텍스트로 그린 글자를 모아 본다: 머리 · 그림 이름 · 횟수 ·
 * 한 줄 · 바닥글은 있고, 출생 값(날짜 · 시각)과 생일은 없다. A/B/C 그림 모두 예외 없이 그려진다.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { drawShareCard } from '@/components/yearReport/shareCardDraw'
import { buildYearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { buildYearCalendarView } from '@/lib/destiny/yearReport/calendarView'

const NOW = new Date('2027-01-20T17:00:00Z')
const fx = (n: string) =>
  JSON.parse(readFileSync(join(__dirname, '../../fixtures/yearReport', n), 'utf-8'))

/** 모든 메서드는 no-op, 글자만 모은다. */
function fakeCtx() {
  const texts: string[] = []
  const grad = { addColorStop: () => {} }
  const target: Record<string, unknown> = {
    fillText: (t: string) => texts.push(t),
    measureText: (t: string) => ({ width: t.length * 20 }),
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
  }
  const ctx = new Proxy(target, {
    get: (o, k: string) => (k in o ? o[k] : () => {}),
    set: (o, k: string, v) => {
      o[k] = v
      return true
    },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts }
}

describe('drawShareCard', () => {
  for (const p of ['A', 'B', 'C']) {
    it(`${p}: draws the card text and never a birth value`, () => {
      const f = fx(`${p}.json`)
      const cal = buildYearCalendar(f.cross, f.facts, f.cross.datesTz, NOW)
      const v = buildYearCalendarView({ calendar: cal, text: null, lang: 'en', uidBase: 'r' })
      const { ctx, texts } = fakeCtx()
      drawShareCard(ctx, v.share)
      const all = texts.join('\n')
      expect(all).toContain(v.share.header)
      expect(all).toContain(v.share.count)
      expect(all).toContain(v.share.footer)
      expect(all).not.toMatch(/\d{4}-\d{2}-\d{2}|\b\d{1,2}:\d{2}\b/)
      for (const d of Object.values(v.days).filter((x) => x.kind === 'birthday'))
        expect(all).not.toContain(d.dateShort)
    })
  }
})
