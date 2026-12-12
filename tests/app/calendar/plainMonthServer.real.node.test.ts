/**
 * 쉬운 달력 서버 길(loadPlainMonth) — 진짜 엔진(Swiss Ephemeris) + 메모리 DB 로 잠근다.
 *
 *  - 일 티어를 빼고 어셈블(assembleMonthTiers · 펼침일 1일)해도, 예전 페이지 길(assembleTiers ·
 *    펼침일 = 오늘)과 PlainMonth 가 바이트 그대로 같다.
 *  - PlainMonth 는 now 와 무관하다 — 다른 달의 now 로 만들어도 같다(그래서 달 단위 캐시가 맞다).
 *  - 배포 태그가 있으면 두 번째 방문은 작은 행 하나만 읽는다(본명 로더를 부르지 않는다).
 *    태그가 없으면 쉬운 달력 행을 쓰지 않는다.
 *  - 캐시 쓰기를 응답 뒤로 미뤄도(deferWrite) 저장되는 월 셀은 빌드 직후와 같다(어셈블이 셀을
 *    바꾸지 않는다) — JSON 왕복 뒤에도 같은 PlainMonth.
 *
 * 합성 예시 인물(1995-02-09 06:40 서울)만 쓴다.
 *
 * @vitest-environment node
 */
import { it, expect, vi, beforeAll } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

// 메모리 DB — JSON 왕복으로 저장해 진짜 Postgres JSON 컬럼처럼 참조를 끊는다.
const { store } = vi.hoisted(() => ({ store: new Map<string, string>() }))
vi.mock('@/lib/db/prisma', () => {
  const k = (w: {
    birthKey?: string
    birthKey_monthKey?: { birthKey: string; monthKey: string }
  }) =>
    w.birthKey_monthKey
      ? `cell|${w.birthKey_monthKey.birthKey}|${w.birthKey_monthKey.monthKey}`
      : `natal|${w.birthKey}`
  const model = () => ({
    findUnique: async ({ where }: { where: Parameters<typeof k>[0] }) => {
      const v = store.get(k(where))
      return v ? JSON.parse(v) : null
    },
    upsert: async ({ where, create }: { where: Parameters<typeof k>[0]; create: unknown }) => {
      store.set(k(where), JSON.stringify(create))
      return create
    },
  })
  return { prisma: { natalContextCache: model(), calendarBuildCache: model() }, Prisma: {} }
})

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { buildCalendar } = await import('@/lib/calendar-engine/index')
const { assembleTiers } = await import('@/app/calendar/assembleTiers')
const {
  balanceStableFor,
  loadPlainMonth,
  natalLoader,
  plainMonthFromAssembled,
  plainNatalOf,
  plainRowKey,
} = await import('@/app/calendar/plainMonthServer')
const { SAMPLE_BIRTH } = await import('@/app/calendar/preview/sample')

type Plain = Awaited<ReturnType<typeof loadPlainMonth>>

const NOW = new Date('2026-12-11T03:00:00Z')
const YM = '2026-12'
const TAG = 'abc1234def56'
let oldPage: Plain
let freshCellsJson: string

describeRealEphemeris('loadPlainMonth on the real engine (sample person, Dec 2026)', () => {
  beforeAll(async () => {
    // 예전 페이지 길: 셀 → assembleTiers(일 티어 포함, 펼침일 = 오늘) → PlainMonth.
    const natal = await buildNatalContext({ ...SAMPLE_BIRTH, now: NOW })
    const cells = await buildCalendar(
      natal,
      { start: '2026-12-01T00:00:00.000Z', end: '2026-12-31T23:59:59.999Z', granularity: 'day' },
      { includeEvidence: false }
    )
    freshCellsJson = JSON.stringify(cells)
    const a = await assembleTiers({
      natal,
      cells,
      lang: 'en',
      birthYear: 1995,
      targetYear: 2026,
      targetMonth: 12,
      targetDay: 11,
      targetDayIso: '2026-12-11',
      sex: '남',
      birthDisplay: '',
      whoBirthLine: '',
      place: '',
      focusDayCell: null,
      now: NOW,
      scope: 'month',
    })
    oldPage = plainMonthFromAssembled({
      locale: 'en',
      month: a.month,
      cells,
      dayMasterStem: a.user.ilgan.hanja,
      timeZone: SAMPLE_BIRTH.timeZone,
      timeUnknown: false,
      balanceStable: balanceStableFor(SAMPLE_BIRTH, false),
      natal: plainNatalOf(natal, SAMPLE_BIRTH, false),
    })
    // p2: the month carries 'Your chart in plain words' and every day its evidence card.
    expect(oldPage.chart).not.toBeNull()
    expect(oldPage.days.every((d) => d.ev)).toBe(true)
  }, 120_000)

  it('month-only assembly gives the same PlainMonth as the old page path; writes can wait', async () => {
    store.clear()
    const tasks: Array<() => Promise<void>> = []
    const defer = (t: () => Promise<void>) => {
      tasks.push(t)
    }
    const natal = vi.fn(natalLoader(SAMPLE_BIRTH, NOW, defer))
    const m = await loadPlainMonth({
      birth: SAMPLE_BIRTH,
      natal,
      ym: YM,
      locale: 'en',
      timeUnknown: false,
      now: NOW,
      cacheTag: TAG,
      deferWrite: defer,
    })
    expect(JSON.stringify(m)).toBe(JSON.stringify(oldPage))
    expect(natal).toHaveBeenCalledTimes(1)
    // 응답 전에는 아무것도 쓰지 않았다. 쓰기는 본명 · 월 셀 · 쉬운 달력 행 3개.
    expect(store.size).toBe(0)
    expect(tasks).toHaveLength(3)
    for (const t of tasks) await t()
    expect(store.size).toBe(3)
    const cellRow = [...store.entries()].find(([key]) => /^cell\|[^|]+\|2026-12:/.test(key))
    expect(cellRow).toBeTruthy()
    expect(JSON.stringify(JSON.parse(cellRow![1]).data)).toBe(freshCellsJson)
    expect([...store.keys()].some((key) => key.endsWith(`|${plainRowKey(YM, 'en', TAG)}`))).toBe(
      true
    )
  }, 120_000)

  it('a second visit reads only the small row (no natal load)', async () => {
    const natal = vi.fn(natalLoader(SAMPLE_BIRTH, NOW))
    const m = await loadPlainMonth({
      birth: SAMPLE_BIRTH,
      natal,
      ym: YM,
      locale: 'en',
      timeUnknown: false,
      now: NOW,
      cacheTag: TAG,
    })
    expect(natal).not.toHaveBeenCalled()
    expect(JSON.stringify(m)).toBe(JSON.stringify(oldPage))
  }, 60_000)

  it('does not depend on now, and writes no plain row without a deploy tag', async () => {
    store.clear()
    const later = new Date('2027-01-20T12:00:00Z')
    const m = await loadPlainMonth({
      birth: SAMPLE_BIRTH,
      natal: natalLoader(SAMPLE_BIRTH, later),
      ym: YM,
      locale: 'en',
      timeUnknown: false,
      now: later,
      cacheTag: null,
    })
    expect(JSON.stringify(m)).toBe(JSON.stringify(oldPage))
    expect([...store.keys()].some((key) => key.includes('|plain:'))).toBe(false)
  }, 120_000)
})
