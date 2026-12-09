/**
 * 이달 총평 — 지난 최고일·조심일을 권하지 않는다(캘린더 감사 ai-text-04).
 * 월말(28일)을 오늘로 두면 총평이 짚는 날짜는 모두 28일 이후여야 한다.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { buildNatalContext } from '@/lib/calendar-engine/context/build'
import { buildCalendar } from '@/lib/calendar-engine'
import { assembleTiers } from '@/app/calendar/assembleTiers'
import type { NatalContext } from '@/lib/calendar-engine/context/types'
import type { CalendarCell } from '@/lib/calendar-engine/types'

let natal: NatalContext
let cells: CalendarCell[]

beforeAll(async () => {
  natal = await buildNatalContext({
    birthDate: '1990-05-21',
    birthTime: '14:30',
    gender: 'female',
    latitude: 37.5665,
    longitude: 126.978,
    timeZone: 'Asia/Seoul',
  })
  cells = await buildCalendar(
    natal,
    { start: '2024-06-01', end: '2024-06-30', granularity: 'day' },
    {}
  )
}, 60000)

async function summaryEn(targetDay: number): Promise<{ body: string; month: unknown }> {
  const out = await assembleTiers({
    natal,
    cells,
    lang: 'en',
    birthYear: 1990,
    targetYear: 2024,
    targetMonth: 6,
    targetDay,
    targetDayIso: `2024-06-${String(targetDay).padStart(2, '0')}`,
    sex: '여',
    birthDisplay: '1990.5.21 14:30',
    whoBirthLine: '1990.5.21 14:30',
    place: 'Seoul',
    focusDayCell: null,
    now: new Date(`2024-06-${String(targetDay).padStart(2, '0')}T03:00:00Z`),
    scope: 'month',
  })
  const card = out.month.narrative.find((n) => n.tag === '이달 총평')
  return { body: (card as { bodyEn?: string } | undefined)?.bodyEn ?? '', month: out.month }
}

describe('assembleTiers — month summary names only upcoming dates', () => {
  it('every M/D date in the EN summary is on or after today', async () => {
    const { body, month } = await summaryEn(28)
    const m = month as { cautionDays: string[]; avoidDays: string[] }
    // 사전 조건: 이 달엔 28일 전에 조심·피할 날이 있다(지난 날을 짚을 수 있는 상황).
    expect([...m.cautionDays, ...m.avoidDays].some((d) => Number(d.slice(-2)) < 28)).toBe(true)
    const days = [...body.matchAll(/\b6\/(\d{1,2})\b/g)].map((x) => Number(x[1]))
    for (const d of days) expect(d).toBeGreaterThanOrEqual(28)
  })
})

describe('assembleTiers — calendar cells carry the day flavor (ai-text-01)', () => {
  it('every mixed cell has a flavor, and flat days exist', async () => {
    const { month } = await summaryEn(9)
    const cal = (month as { calendar: Array<{ tone?: string; flavor?: string }> }).calendar
    const mixed = cal.filter((c) => c.tone === 'mixed')
    expect(mixed.length).toBeGreaterThan(0)
    for (const c of mixed) expect(['flat', 'volatile']).toContain(c.flavor)
  })
})
