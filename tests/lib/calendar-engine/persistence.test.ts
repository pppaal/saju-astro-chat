import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { BuildContextInput } from '@/lib/calendar-engine/context/build'
import type { NatalContext } from '@/lib/calendar-engine/context/types'
import type { CalendarCell, CalendarBuildOptions } from '@/lib/calendar-engine/types'

/**
 * persistence.ts — DB 캐시 wiring. prisma/build/index/logger 를 mock 해
 * cache-hit / cache-miss / fail-soft (read·write 실패) 경로를 검증한다.
 * 실제 네트워크/DB 없음.
 */

// ── Mocks ────────────────────────────────────────────────────────────────────
const natalFindUnique = vi.fn()
const natalUpsert = vi.fn()
const cellsFindUnique = vi.fn()
const cellsUpsert = vi.fn()
const cellsDeleteMany = vi.fn()

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    natalContextCache: {
      findUnique: (...a: unknown[]) => natalFindUnique(...a),
      upsert: (...a: unknown[]) => natalUpsert(...a),
    },
    calendarBuildCache: {
      findUnique: (...a: unknown[]) => cellsFindUnique(...a),
      upsert: (...a: unknown[]) => cellsUpsert(...a),
      deleteMany: (...a: unknown[]) => cellsDeleteMany(...a),
    },
  },
  Prisma: {},
}))

const warn = vi.fn()
vi.mock('@/lib/logger', () => ({
  logger: { warn: (...a: unknown[]) => warn(...a), info: vi.fn(), error: vi.fn() },
}))

const buildNatalContext = vi.fn()
vi.mock('@/lib/calendar-engine/context/build', () => ({
  buildNatalContext: (...a: unknown[]) => buildNatalContext(...a),
}))

const buildCalendar = vi.fn()
vi.mock('@/lib/calendar-engine/index', () => ({
  buildCalendar: (...a: unknown[]) => buildCalendar(...a),
  // real-ish stable key — only needs to be deterministic for these tests.
  makeOptionsKey: (opts: CalendarBuildOptions = {}) => JSON.stringify(opts),
}))

// Import AFTER mocks are registered.
import {
  getOrBuildNatalContext,
  getOrBuildMonthCells,
  getFocusDayCell,
  getOrBuildDerivedRow,
  CALENDAR_ENGINE_VERSION,
  CALENDAR_ROW_PREFIX,
} from '@/lib/calendar-engine/persistence'
import { decodeBlob, encodeBlob } from '@/lib/calendar-engine/blobCodec'

const INPUT: BuildContextInput = {
  birthDate: '1990-05-15',
  birthTime: '08:30',
  gender: 'male',
  latitude: 37.5665,
  longitude: 126.978,
  timeZone: 'Asia/Seoul',
}

const FAKE_NATAL = { saju: { tag: 'natal' } } as unknown as NatalContext

function cell(dateIso: string): CalendarCell {
  return { datetime: `${dateIso}T00:00:00.000Z` } as unknown as CalendarCell
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('getOrBuildNatalContext', () => {
  it('cache hit: engineSignature 일치 row 면 빌드 없이 캐시 data 반환', async () => {
    natalFindUnique.mockResolvedValue({
      engineSignature: CALENDAR_ENGINE_VERSION,
      data: FAKE_NATAL,
    })
    const res = await getOrBuildNatalContext(INPUT)
    expect(res).toBe(FAKE_NATAL)
    expect(buildNatalContext).not.toHaveBeenCalled()
    expect(natalUpsert).not.toHaveBeenCalled()
  })

  it('engineSignature 불일치 row 면 빌드 후 upsert', async () => {
    natalFindUnique.mockResolvedValue({ engineSignature: 'v1', data: { stale: true } })
    buildNatalContext.mockResolvedValue(FAKE_NATAL)
    natalUpsert.mockResolvedValue({})
    const res = await getOrBuildNatalContext(INPUT)
    expect(res).toBe(FAKE_NATAL)
    // now 를 한 번 읽어 키와 빌드가 같은 순간을 쓴다(G12) — 입력 + now.
    expect(buildNatalContext).toHaveBeenCalledWith({ ...INPUT, now: expect.any(Date) })
    expect(natalUpsert).toHaveBeenCalledTimes(1)
    const arg = natalUpsert.mock.calls[0][0]
    expect(arg.create.engineSignature).toBe(CALENDAR_ENGINE_VERSION)
  })

  it('cache miss(null row): 빌드 후 upsert', async () => {
    natalFindUnique.mockResolvedValue(null)
    buildNatalContext.mockResolvedValue(FAKE_NATAL)
    natalUpsert.mockResolvedValue({})
    const res = await getOrBuildNatalContext(INPUT)
    expect(res).toBe(FAKE_NATAL)
    expect(natalUpsert).toHaveBeenCalledTimes(1)
  })

  it('read 실패는 fail-soft: warn 후 빌드 진행', async () => {
    natalFindUnique.mockRejectedValue(new Error('db down'))
    buildNatalContext.mockResolvedValue(FAKE_NATAL)
    natalUpsert.mockResolvedValue({})
    const res = await getOrBuildNatalContext(INPUT)
    expect(res).toBe(FAKE_NATAL)
    expect(warn).toHaveBeenCalled()
    expect(buildNatalContext).toHaveBeenCalled()
  })

  it('write 실패는 fail-soft: warn 후에도 빌드 결과 반환', async () => {
    natalFindUnique.mockResolvedValue(null)
    buildNatalContext.mockResolvedValue(FAKE_NATAL)
    natalUpsert.mockRejectedValue(new Error('write fail'))
    const res = await getOrBuildNatalContext(INPUT)
    expect(res).toBe(FAKE_NATAL)
    expect(warn).toHaveBeenCalled()
  })

  it('birthKey 가 입력에 결정적이다(같은 입력→같은 where.birthKey)', async () => {
    natalFindUnique.mockResolvedValue({
      engineSignature: CALENDAR_ENGINE_VERSION,
      data: FAKE_NATAL,
    })
    await getOrBuildNatalContext(INPUT)
    await getOrBuildNatalContext(INPUT)
    const k1 = natalFindUnique.mock.calls[0][0].where.birthKey
    const k2 = natalFindUnique.mock.calls[1][0].where.birthKey
    expect(k1).toBe(k2)
    expect(k1).toMatch(/^[0-9a-f]{32}$/)
  })

  it('다른 입력은 다른 birthKey 를 만든다', async () => {
    natalFindUnique.mockResolvedValue({
      engineSignature: CALENDAR_ENGINE_VERSION,
      data: FAKE_NATAL,
    })
    await getOrBuildNatalContext(INPUT)
    await getOrBuildNatalContext({ ...INPUT, gender: 'female' })
    const k1 = natalFindUnique.mock.calls[0][0].where.birthKey
    const k2 = natalFindUnique.mock.calls[1][0].where.birthKey
    expect(k1).not.toBe(k2)
  })

  // G12 — 본명 컨텍스트에서 now 에 기대는 건 대운 목록 길이뿐(최소 10칸, 만 나이가 첫 대운
  // + 100 을 넘으면 지금 칸까지). 키는 now 가 아니라 그 길이를 정하는 값을 접는다:
  // 만 99세 이하는 예전 birthKey 그대로(월 셀 키와 같음), 만 100세+ 는 만 나이별.
  describe('now 주입 + 대운 목록 길이 키 (G12)', () => {
    const OLD: BuildContextInput = {
      birthDate: '1925-03-30',
      birthTime: '08:44',
      gender: 'female',
      latitude: 40.4812,
      longitude: -73.8248,
      timeZone: 'America/New_York',
    }
    const keyAt = async (input: BuildContextInput, iso: string) => {
      natalFindUnique.mockClear()
      await getOrBuildNatalContext({ ...input, now: new Date(iso) })
      return natalFindUnique.mock.calls[0][0].where.birthKey as string
    }
    const monthKey = async (input: BuildContextInput) => {
      cellsFindUnique.mockClear()
      cellsFindUnique.mockResolvedValue({ data: [] })
      await getOrBuildMonthCells(input, FAKE_NATAL, 2026, 11)
      return cellsFindUnique.mock.calls[0][0].where.birthKey_monthKey.birthKey as string
    }
    beforeEach(() => {
      natalFindUnique.mockResolvedValue({
        engineSignature: CALENDAR_ENGINE_VERSION,
        data: FAKE_NATAL,
      })
    })

    it('만 99세 이하: now 가 달라도 키가 같고, 월 셀의 birthKey 와 같다', async () => {
      const a = await keyAt(INPUT, '2000-01-01T00:00:00Z')
      const b = await keyAt(INPUT, '2026-11-26T00:00:00Z')
      expect(a).toBe(b)
      expect(a).toBe(await monthKey(INPUT))
      // 1925 출생도 만 99세(2024-11-25)까지는 예전 키 그대로.
      expect(await keyAt(OLD, '2024-11-25T15:00:00Z')).toBe(await monthKey(OLD))
    })

    it('만 100세+: 만 나이마다 키가 갈리고, 같은 나이 안에서는 같다 (출생 tz 생일 기준)', async () => {
      const age99 = await keyAt(OLD, '2025-03-30T03:00:00Z') // 뉴욕 03-29 23:00 — 아직 99
      const age100 = await keyAt(OLD, '2025-03-30T05:00:00Z') // 뉴욕 03-30 01:00 — 100
      const age101a = await keyAt(OLD, '2026-11-25T03:00:00Z')
      const age101b = await keyAt(OLD, '2027-01-15T12:00:00Z')
      expect(age99).toBe(await monthKey(OLD))
      expect(age100).not.toBe(age99)
      expect(age101a).not.toBe(age100)
      expect(age101a).toBe(age101b)
      expect(age101a).toMatch(/^[0-9a-f]{32}$/)
    })

    it('주입된 now 그대로 빌드에 넘긴다 (miss 경로)', async () => {
      natalFindUnique.mockResolvedValue(null)
      buildNatalContext.mockResolvedValue(FAKE_NATAL)
      natalUpsert.mockResolvedValue({})
      const now = new Date('2026-11-25T03:00:00Z')
      await getOrBuildNatalContext({ ...OLD, now })
      expect(buildNatalContext).toHaveBeenCalledWith({ ...OLD, now })
    })
  })

  it('lunar/leap 옵션도 birthKey 에 반영된다', async () => {
    natalFindUnique.mockResolvedValue({
      engineSignature: CALENDAR_ENGINE_VERSION,
      data: FAKE_NATAL,
    })
    await getOrBuildNatalContext({ ...INPUT, calendarType: 'lunar', lunarLeap: true })
    await getOrBuildNatalContext({ ...INPUT, calendarType: 'lunar', lunarLeap: false })
    const k1 = natalFindUnique.mock.calls[0][0].where.birthKey
    const k2 = natalFindUnique.mock.calls[1][0].where.birthKey
    expect(k1).not.toBe(k2)
  })
})

describe('getOrBuildMonthCells', () => {
  const CELLS = [cell('2026-02-10')]

  it('cache hit 반환', async () => {
    cellsFindUnique.mockResolvedValue({ data: CELLS })
    const res = await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 2)
    expect(res).toBe(CELLS)
    expect(buildCalendar).not.toHaveBeenCalled()
  })

  it('cache miss: 그 달 범위(말일 계산)로 빌드', async () => {
    cellsFindUnique.mockResolvedValue(null)
    buildCalendar.mockResolvedValue(CELLS)
    cellsUpsert.mockResolvedValue({})
    await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 2)
    const range = buildCalendar.mock.calls[0][1]
    // 2026-02 는 28일.
    expect(range.start).toBe('2026-02-01T00:00:00.000Z')
    expect(range.end).toBe('2026-02-28T23:59:59.999Z')
  })

  it('윤년 2월 말일(29일)을 정확히 계산한다', async () => {
    cellsFindUnique.mockResolvedValue(null)
    buildCalendar.mockResolvedValue(CELLS)
    cellsUpsert.mockResolvedValue({})
    await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2024, 2)
    expect(buildCalendar.mock.calls[0][1].end).toBe('2024-02-29T23:59:59.999Z')
  })

  it('12월 말일(31일)을 계산하고 monthKey 를 zero-pad 한다', async () => {
    cellsFindUnique.mockResolvedValue(null)
    buildCalendar.mockResolvedValue(CELLS)
    cellsUpsert.mockResolvedValue({})
    await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 12)
    const range = buildCalendar.mock.calls[0][1]
    expect(range.start).toBe('2026-12-01T00:00:00.000Z')
    expect(range.end).toBe('2026-12-31T23:59:59.999Z')
    const mk = cellsUpsert.mock.calls[0][0].where.birthKey_monthKey.monthKey
    expect(mk.startsWith(`${CALENDAR_ROW_PREFIX}2026-12:`)).toBe(true)
  })

  it('한 자리 월은 monthKey 에서 zero-pad 된다(2026-03)', async () => {
    cellsFindUnique.mockResolvedValue({ data: CELLS })
    await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 3)
    const mk = cellsFindUnique.mock.calls[0][0].where.birthKey_monthKey.monthKey
    expect(mk.startsWith(`${CALENDAR_ROW_PREFIX}2026-03:`)).toBe(true)
  })

  it('기본 옵션은 includeEvidence:false', async () => {
    cellsFindUnique.mockResolvedValue(null)
    buildCalendar.mockResolvedValue(CELLS)
    cellsUpsert.mockResolvedValue({})
    await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 5)
    expect(buildCalendar.mock.calls[0][2]).toEqual({ includeEvidence: false })
  })

  it('read/write 실패 fail-soft', async () => {
    cellsFindUnique.mockRejectedValue(new Error('r'))
    buildCalendar.mockResolvedValue(CELLS)
    cellsUpsert.mockRejectedValue(new Error('w'))
    const res = await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 5)
    expect(res).toBe(CELLS)
    expect(warn).toHaveBeenCalledTimes(2)
  })
})

describe('getFocusDayCell', () => {
  const ISO = '2026-06-21'

  it('1일 범위를 evidence 포함으로 빌드해 그날 셀을 준다 — 행은 읽지도 남기지도 않는다', async () => {
    const built = [cell('2026-06-21')]
    buildCalendar.mockResolvedValue(built)
    const res = await getFocusDayCell(FAKE_NATAL, ISO)
    expect(res).toBe(built[0])
    expect(buildCalendar.mock.calls[0][0]).toBe(FAKE_NATAL)
    const range = buildCalendar.mock.calls[0][1]
    expect(range.start).toBe('2026-06-21T00:00:00.000Z')
    expect(range.end).toBe('2026-06-21T23:59:59.999Z')
    expect(buildCalendar.mock.calls[0][2]).toEqual({ includeEvidence: true })
    expect(cellsFindUnique).not.toHaveBeenCalled()
    expect(cellsUpsert).not.toHaveBeenCalled()
  })

  it('하루를 세는 곳을 넘기면 그 셀 위치로 빌드한다', async () => {
    buildCalendar.mockResolvedValue([cell('2026-06-21')])
    const la = { timeZone: 'America/Los_Angeles', latitude: 34.05, longitude: -118.24 }
    await getFocusDayCell(FAKE_NATAL, ISO, la)
    expect(buildCalendar.mock.calls[0][2]).toEqual({ includeEvidence: true, cellLocation: la })
  })

  it('날짜가 안 맞으면 첫 셀, 빈 배열이면 null', async () => {
    const other = [cell('2026-06-19')]
    buildCalendar.mockResolvedValueOnce(other).mockResolvedValueOnce([])
    expect(await getFocusDayCell(FAKE_NATAL, ISO)).toBe(other[0])
    expect(await getFocusDayCell(FAKE_NATAL, ISO)).toBeNull()
  })

  it('build 가 throw 하면 null 반환(로그만)', async () => {
    buildCalendar.mockRejectedValue(new Error('build fail'))
    expect(await getFocusDayCell(FAKE_NATAL, ISO)).toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

// ── 압축 행은 자기 키 이름을 쓴다 ─────────────────────────────────────────────────────────
// 평문만 아는 배포가 압축 행을 읽으면 달력이 깨진다. 그래서 키의 앞부분이 다르고, 엔진 버전이 읽힌다.
describe('packed rows under their own key form', () => {
  const CELLS = [{ ...cell('2026-12-01'), zebra: 1, a: { bb: 1, b: '좋은 날 ✦' } }]
  const keyOf = (fn: ReturnType<typeof vi.fn>, i = 0) =>
    fn.mock.calls[i][0].where.birthKey_monthKey.monthKey as string

  it('the prefix names the storage form and the engine version, readable', () => {
    expect(CALENDAR_ROW_PREFIX).toBe(`br1:${CALENDAR_ENGINE_VERSION}:`)
  })

  it('month cells: asks for and writes only the packed key, never the plain one', async () => {
    cellsFindUnique.mockResolvedValue(null)
    buildCalendar.mockResolvedValue(CELLS)
    cellsUpsert.mockResolvedValue({})
    await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 12)
    const key = `${CALENDAR_ROW_PREFIX}2026-12:${JSON.stringify({ includeEvidence: false })}`
    expect(cellsFindUnique).toHaveBeenCalledTimes(1)
    expect(keyOf(cellsFindUnique)).toBe(key)
    expect(keyOf(cellsUpsert)).toBe(key)
    expect(cellsUpsert.mock.calls[0][0].create.monthKey).toBe(key)
  })

  it('stores the packed form and gives back the same text on the next visit', async () => {
    cellsFindUnique.mockResolvedValue(null)
    buildCalendar.mockResolvedValue(CELLS)
    cellsUpsert.mockResolvedValue({})
    await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 12)
    const { create, update } = cellsUpsert.mock.calls[0][0]
    expect(create.data).toMatchObject({ __c: 'br1' })
    expect(update.data).toEqual(create.data)

    cellsFindUnique.mockResolvedValue({ data: create.data })
    const again = await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 12)
    expect(JSON.stringify(again)).toBe(JSON.stringify(CELLS))
    expect(buildCalendar).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['text that cannot be unpacked', { __c: 'br1', d: 'bm90IGJyb3RsaQ==' }],
    ['the mark but no text', { __c: 'br1' }],
  ])('a damaged row (%s) counts as a miss and is replaced', async (_label, data) => {
    cellsFindUnique.mockResolvedValue({ data })
    buildCalendar.mockResolvedValue(CELLS)
    cellsUpsert.mockResolvedValue({})
    expect(await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 12)).toBe(CELLS)
    expect(await getOrBuildDerivedRow(INPUT, 'plain:2026-12:en:p5:abc', async () => 7)).toBe(7)
    expect(warn).toHaveBeenCalledTimes(2)
    expect(cellsUpsert).toHaveBeenCalledTimes(2)
    expect(cellsUpsert.mock.calls[0][0].update.data).toEqual(encodeBlob(CELLS))
  })
})

describe('io.store: false (the result is shown, no row is left)', () => {
  it('month cells: builds and writes nothing, but still uses a row that is there', async () => {
    const CELLS = [cell('2026-12-01')]
    buildCalendar.mockResolvedValue(CELLS)
    cellsFindUnique.mockResolvedValue(null)
    const deferWrite = vi.fn()
    const opts = { includeEvidence: false }
    const io = { store: false, deferWrite }
    expect(await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 12, opts, io)).toBe(CELLS)
    expect(deferWrite).not.toHaveBeenCalled()
    expect(cellsUpsert).not.toHaveBeenCalled()

    cellsFindUnique.mockResolvedValue({ data: encodeBlob([cell('2026-12-02')]) })
    const hit = await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 12, opts, io)
    expect(hit).toEqual([cell('2026-12-02')])
    expect(buildCalendar).toHaveBeenCalledTimes(1)
  })

  it('natal: builds and writes nothing', async () => {
    natalFindUnique.mockResolvedValue(null)
    buildNatalContext.mockResolvedValue(FAKE_NATAL)
    expect(await getOrBuildNatalContext(INPUT, { store: false })).toBe(FAKE_NATAL)
    expect(natalUpsert).not.toHaveBeenCalled()
  })
})

// ── 쓰기 연기(after()) · 본명 Promise · 파생 행 — perf 보고 권고 2 · 3 ─────────────────────
describe('deferred cache writes (io.deferWrite)', () => {
  it('natal: the write goes to deferWrite and is not awaited before returning', async () => {
    natalFindUnique.mockResolvedValue(null)
    buildNatalContext.mockResolvedValue(FAKE_NATAL)
    natalUpsert.mockResolvedValue({})
    const tasks: Array<() => Promise<void>> = []
    const res = await getOrBuildNatalContext(INPUT, { deferWrite: (t) => tasks.push(t) })
    expect(res).toBe(FAKE_NATAL)
    expect(natalUpsert).not.toHaveBeenCalled()
    expect(tasks).toHaveLength(1)
    await tasks[0]()
    expect(natalUpsert).toHaveBeenCalledTimes(1)
  })

  it('month cells: deferred write, and a failing deferred write only warns', async () => {
    cellsFindUnique.mockResolvedValue(null)
    const CELLS = [cell('2026-12-01')]
    buildCalendar.mockResolvedValue(CELLS)
    cellsUpsert.mockRejectedValue(new Error('w'))
    const tasks: Array<() => Promise<void>> = []
    const res = await getOrBuildMonthCells(
      INPUT,
      FAKE_NATAL,
      2026,
      12,
      { includeEvidence: false },
      { deferWrite: (t) => tasks.push(t) }
    )
    expect(res).toBe(CELLS)
    expect(cellsUpsert).not.toHaveBeenCalled()
    await expect(tasks[0]()).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('without deferWrite the write is awaited as before (cron, scripts)', async () => {
    cellsFindUnique.mockResolvedValue(null)
    buildCalendar.mockResolvedValue([cell('2026-12-01')])
    let written = false
    cellsUpsert.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 5))
      written = true
    })
    await getOrBuildMonthCells(INPUT, FAKE_NATAL, 2026, 12)
    expect(written).toBe(true)
  })
})

describe('getOrBuildMonthCells with a natal promise', () => {
  it('reads the month row before natal resolves, and never waits for natal on a hit', async () => {
    const CELLS = [cell('2026-12-01')]
    cellsFindUnique.mockResolvedValue({ data: CELLS })
    let resolveNatal: (n: NatalContext) => void = () => undefined
    const natalP = new Promise<NatalContext>((r) => {
      resolveNatal = r
    })
    const res = await getOrBuildMonthCells(INPUT, natalP, 2026, 12)
    expect(res).toBe(CELLS)
    expect(cellsFindUnique).toHaveBeenCalledTimes(1)
    expect(buildCalendar).not.toHaveBeenCalled()
    resolveNatal(FAKE_NATAL)
  })

  it('on a miss it waits for natal and builds with the resolved value', async () => {
    cellsFindUnique.mockResolvedValue(null)
    buildCalendar.mockResolvedValue([cell('2026-12-01')])
    cellsUpsert.mockResolvedValue({})
    await getOrBuildMonthCells(INPUT, Promise.resolve(FAKE_NATAL), 2026, 12)
    expect(buildCalendar.mock.calls[0][0]).toBe(FAKE_NATAL)
  })
})

describe('getOrBuildDerivedRow (small view-model rows)', () => {
  const KEY = 'plain:2026-12:en:p1:abc1234'

  it('hit: returns the row and never builds', async () => {
    cellsFindUnique.mockResolvedValue({ data: { ym: '2026-12' } })
    const build = vi.fn()
    const res = await getOrBuildDerivedRow(INPUT, KEY, build)
    expect(res).toEqual({ ym: '2026-12' })
    expect(build).not.toHaveBeenCalled()
    expect(cellsFindUnique.mock.calls[0][0].where.birthKey_monthKey.monthKey).toBe(
      CALENDAR_ROW_PREFIX + KEY
    )
  })

  it('miss: builds, then writes the same key (deferred when asked)', async () => {
    cellsFindUnique.mockResolvedValue(null)
    cellsUpsert.mockResolvedValue({})
    const tasks: Array<() => Promise<void>> = []
    const res = await getOrBuildDerivedRow(INPUT, KEY, async () => ({ ym: '2026-12' }), {
      deferWrite: (t) => tasks.push(t),
    })
    expect(res).toEqual({ ym: '2026-12' })
    expect(cellsUpsert).not.toHaveBeenCalled()
    await tasks[0]()
    const arg = cellsUpsert.mock.calls[0][0]
    expect(arg.where.birthKey_monthKey.monthKey).toBe(CALENDAR_ROW_PREFIX + KEY)
    expect(decodeBlob(arg.create.data)).toEqual({ ym: '2026-12' })
  })

  it('uses the same birth key as the natal row (engine version folded in)', async () => {
    natalFindUnique.mockResolvedValue({ engineSignature: CALENDAR_ENGINE_VERSION, data: {} })
    cellsFindUnique.mockResolvedValue({ data: {} })
    await getOrBuildNatalContext(INPUT)
    await getOrBuildDerivedRow(INPUT, KEY, vi.fn())
    expect(cellsFindUnique.mock.calls[0][0].where.birthKey_monthKey.birthKey).toBe(
      natalFindUnique.mock.calls[0][0].where.birthKey
    )
  })

  it('read and write failures are fail-soft', async () => {
    cellsFindUnique.mockRejectedValue(new Error('r'))
    cellsUpsert.mockRejectedValue(new Error('w'))
    const res = await getOrBuildDerivedRow(INPUT, KEY, async () => 7, {
      stalePrefix: 'plain:2026-12:en:',
    })
    expect(res).toBe(7)
    expect(warn).toHaveBeenCalledTimes(2)
    // 새 행을 못 썼으면 옛 행도 지우지 않는다.
    expect(cellsDeleteMany).not.toHaveBeenCalled()
  })

  it('miss with stalePrefix: deletes the same person-month rows of other deploys after writing', async () => {
    cellsFindUnique.mockResolvedValue(null)
    cellsUpsert.mockResolvedValue({})
    cellsDeleteMany.mockResolvedValue({ count: 2 })
    const tasks: Array<() => Promise<void>> = []
    await getOrBuildDerivedRow(INPUT, KEY, async () => ({ ym: '2026-12' }), {
      deferWrite: (t) => tasks.push(t),
      stalePrefix: 'plain:2026-12:en:',
    })
    expect(cellsDeleteMany).not.toHaveBeenCalled()
    await tasks[0]()
    const birthKey = cellsUpsert.mock.calls[0][0].where.birthKey_monthKey.birthKey
    // 같은 형식 · 같은 엔진의 행만 — 평문 행은 밤 정리(dataRetention)가 치운다.
    expect(cellsDeleteMany).toHaveBeenCalledWith({
      where: {
        birthKey,
        monthKey: {
          startsWith: `${CALENDAR_ROW_PREFIX}plain:2026-12:en:`,
          not: CALENDAR_ROW_PREFIX + KEY,
        },
      },
    })
  })

  it('a hit never deletes, and a cleanup failure is fail-soft', async () => {
    cellsFindUnique.mockResolvedValue({ data: 1 })
    await getOrBuildDerivedRow(INPUT, KEY, vi.fn(), { stalePrefix: 'plain:2026-12:en:' })
    expect(cellsDeleteMany).not.toHaveBeenCalled()
    cellsFindUnique.mockResolvedValue(null)
    cellsUpsert.mockResolvedValue({})
    cellsDeleteMany.mockRejectedValue(new Error('d'))
    const res = await getOrBuildDerivedRow(INPUT, KEY, async () => 3, {
      stalePrefix: 'plain:2026-12:en:',
    })
    expect(res).toBe(3)
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
