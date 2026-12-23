/**
 * 쉬운 달력 서버 길(loadPlainMonth) — 진짜 엔진(Swiss Ephemeris) + 메모리 DB 로 잠근다.
 *
 *  - 일 티어를 빼고 어셈블(assembleMonthTiers · 펼침일 1일)해도, 예전 페이지 길(assembleTiers ·
 *    펼침일 = 오늘)과 PlainMonth 가 바이트 그대로 같다.
 *  - PlainMonth 는 now 와 무관하다 — 다른 달의 now 로 만들어도 같다(그래서 달 단위 캐시가 맞다).
 *  - 배포 태그가 있으면 본명과 완성된 달(압축)만 남기고, 두 번째 방문은 그 작은 행 하나만 읽는다
 *    (본명 로더를 부르지 않는다). 월 셀은 다시 읽을 사람이 없어 남기지 않는다.
 *  - 태그가 없으면 쉬운 달력 행을 쓰지 않고, 다시 쓸 수 있는 월 셀만 압축해 남긴다. 캐시 쓰기를 응답
 *    뒤로 미뤄도(deferWrite) 그 셀은 빌드 직후와 글자까지 같다(어셈블이 셀을 바꾸지 않는다).
 *  - 평문만 아는 배포가 남긴 행(접두 없는 키)은 읽지 않는다.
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
const { CALENDAR_ROW_PREFIX } = await import('@/lib/calendar-engine/persistence')
const { decodeBlob } = await import('@/lib/calendar-engine/blobCodec')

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
    // 응답 전에는 아무것도 쓰지 않았다. 쓰기는 본명 · 쉬운 달력 행 2개 — 월 셀은 남기지 않는다.
    expect(store.size).toBe(0)
    expect(tasks).toHaveLength(2)
    for (const t of tasks) await t()
    expect(store.size).toBe(2)
    const rows = [...store].filter(([key]) => key.startsWith('cell|'))
    expect(rows).toHaveLength(1)
    const [key, row] = rows[0]
    expect(key.endsWith(`|${CALENDAR_ROW_PREFIX}${plainRowKey(YM, 'en', TAG)}`)).toBe(true)
    const { data } = JSON.parse(row)
    expect(JSON.stringify(decodeBlob(data))).toBe(JSON.stringify(oldPage))
    expect(JSON.stringify(data).length).toBeLessThan(JSON.stringify(oldPage).length / 5)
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

  it('does not read a plain row an older deploy left under the old key', async () => {
    const [packed] = [...store.keys()].filter((key) => key.startsWith('cell|'))
    const old = packed.replace(CALENDAR_ROW_PREFIX, '')
    store.delete(packed)
    store.set(old, JSON.stringify({ data: { ...oldPage, ym: 'old row' } }))
    const m = await loadPlainMonth({
      birth: SAMPLE_BIRTH,
      natal: natalLoader(SAMPLE_BIRTH, NOW),
      ym: YM,
      locale: 'en',
      timeUnknown: false,
      now: NOW,
      cacheTag: TAG,
    })
    expect(JSON.stringify(m)).toBe(JSON.stringify(oldPage))
    // 새 행은 자기 키로 — 예전 배포가 읽는 행은 그대로다.
    expect(store.has(packed)).toBe(true)
    expect(JSON.parse(store.get(old)!).data.ym).toBe('old row')
  }, 120_000)

  it('does not depend on now; without a deploy tag only the packed month cells are kept', async () => {
    store.clear()
    const later = new Date('2027-01-20T12:00:00Z')
    const tasks: Array<() => Promise<void>> = []
    const defer = (t: () => Promise<void>) => {
      tasks.push(t)
    }
    const load = () =>
      loadPlainMonth({
        birth: SAMPLE_BIRTH,
        natal: natalLoader(SAMPLE_BIRTH, later, defer),
        ym: YM,
        locale: 'en',
        timeUnknown: false,
        now: later,
        cacheTag: null,
        deferWrite: defer,
      })
    expect(JSON.stringify(await load())).toBe(JSON.stringify(oldPage))
    for (const t of tasks.splice(0)) await t()
    const rows = [...store].filter(([key]) => key.startsWith('cell|'))
    expect(rows).toHaveLength(1)
    expect(rows[0][0]).toContain(`|${CALENDAR_ROW_PREFIX}${YM}:`)
    expect(JSON.stringify(decodeBlob(JSON.parse(rows[0][1]).data))).toBe(freshCellsJson)
    // 압축해 둔 셀에서 다시 만든 달도 같다(이번엔 새로 쓸 것이 없다).
    expect(JSON.stringify(await load())).toBe(JSON.stringify(oldPage))
    expect(tasks).toHaveLength(0)
  }, 120_000)
})
