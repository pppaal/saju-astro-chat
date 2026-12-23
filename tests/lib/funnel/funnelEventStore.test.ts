/**
 * FunnelEvent 저장·집계 — 공개 쓰기 경로는 DDL 없이 건너뜀, 어드민 집계만 self-heal, 경로 정제,
 * ET 하루 단위 집계(주입 now).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'

vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { logger } from '@/lib/logger'
import {
  FUNNEL_EVENT_DDL,
  isMissingTableError,
  loadFunnelEventDaily,
  recordFunnelEvent,
  sanitizeEventPath,
  __resetFunnelEventHealForTests,
} from '@/lib/funnel/funnelEventStore'

const missingTable = () =>
  Object.assign(new Error('The table `public.FunnelEvent` does not exist'), { code: 'P2021' })

function writeDb() {
  return {
    funnelEvent: { create: vi.fn(async () => ({ id: 'e1' })) },
    $executeRawUnsafe: vi.fn(async () => 0),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  __resetFunnelEventHealForTests()
})

describe('sanitizeEventPath', () => {
  it('keeps the pathname only and rejects non-paths', () => {
    expect(sanitizeEventPath('/destiny?date=1990-01-01&time=08:00#x')).toBe('/destiny')
    expect(sanitizeEventPath('https://evil.example/x')).toBeNull()
    expect(sanitizeEventPath('//evil.example/x')).toBeNull()
    expect(sanitizeEventPath(42)).toBeNull()
    expect(sanitizeEventPath('/' + 'a'.repeat(500))).toHaveLength(200)
    expect(sanitizeEventPath('/tarot/love-and-relationships/three_card.v2~x')).toBe(
      '/tarot/love-and-relationships/three_card.v2~x'
    )
    expect(sanitizeEventPath('/korean-zodiac/table/ox-rabbit')).toBe('/korean-zodiac/table')
  })

  // 자유 텍스트(이름·이메일·생년월일)를 경로에 실어 보내도 저장하지 않는다.
  it('drops paths carrying free text (spaces, @, %, unicode, quotes)', () => {
    for (const raw of [
      '/jane doe jane@x.com 1990-01-01',
      '/destiny/jane@x.com',
      '/destiny/jane%20doe',
      '/destiny/김철수',
      '/destiny/<script>',
      "/destiny/o'neil",
      '/a+b',
    ]) {
      expect(sanitizeEventPath(raw)).toBeNull()
    }
  })
})

describe('isMissingTableError', () => {
  it('detects Prisma and Postgres missing-table errors only', () => {
    expect(isMissingTableError(missingTable())).toBe(true)
    expect(isMissingTableError({ code: '42P01' })).toBe(true)
    expect(isMissingTableError(new Error('relation "FunnelEvent" does not exist'))).toBe(true)
    expect(isMissingTableError({ code: 'P2002' })).toBe(false)
  })
})

describe('recordFunnelEvent', () => {
  it('writes the row with an id-only select and drops an empty meta', async () => {
    const db = writeDb()
    const ok = await recordFunnelEvent(db, {
      type: 'credits_depleted_shown',
      visitorId: 'v'.repeat(32),
      userId: null,
      meta: {},
    })
    expect(ok).toBe(true)
    const arg = db.funnelEvent.create.mock.calls[0][0] as {
      data: Record<string, unknown>
      select: unknown
    }
    expect(arg.select).toEqual({ id: true })
    expect(arg.data).toEqual({
      type: 'credits_depleted_shown',
      visitorId: 'v'.repeat(32),
      userId: null,
      path: null,
      source: null,
    })
  })

  // 공개 비콘(로그인 없음) 경로 — 테이블이 없어도 DDL 을 돌리지 않고, 로그도 프로세스당 1회만.
  it('never runs DDL from the public write path: a missing table returns false', async () => {
    const db = writeDb()
    db.funnelEvent.create.mockRejectedValue(missingTable())
    await expect(
      recordFunnelEvent(db, { type: 'login_prompt_shown', meta: { context: 'tarot' } })
    ).resolves.toBe(false)
    await expect(recordFunnelEvent(db, { type: 'checkout_started' })).resolves.toBe(false)
    await expect(recordFunnelEvent(db, { type: 'checkout_started' })).resolves.toBe(false)
    expect(db.$executeRawUnsafe).not.toHaveBeenCalled()
    expect(db.funnelEvent.create).toHaveBeenCalledTimes(3)
    // 비콘마다 로그를 쌓지 않는다(warn 1회, error·Sentry 없음).
    expect(vi.mocked(logger.warn)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(logger.error)).not.toHaveBeenCalled()
  })

  it('never throws: other DB errors return false without running DDL', async () => {
    const db = writeDb()
    db.funnelEvent.create.mockRejectedValueOnce(Object.assign(new Error('boom'), { code: 'P1001' }))
    await expect(recordFunnelEvent(db, { type: 'checkout_started' })).resolves.toBe(false)
    expect(db.$executeRawUnsafe).not.toHaveBeenCalled()
  })

  it('writes again once the table exists (after the admin self-heal)', async () => {
    const db = writeDb()
    db.funnelEvent.create.mockRejectedValueOnce(missingTable())
    await expect(recordFunnelEvent(db, { type: 'checkout_started' })).resolves.toBe(false)
    await expect(recordFunnelEvent(db, { type: 'checkout_started' })).resolves.toBe(true)
  })
})

describe('loadFunnelEventDaily', () => {
  // 2026-12-10 03:00 UTC = 2026-12-09 22:00 ET → 오늘(ET) 은 12-09.
  const now = new Date('2026-12-10T03:00:00.000Z')

  it('groups by ET day with zero-filled days, totals and people', async () => {
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        { type: 'login_prompt_shown', day: '2026-12-09', events: BigInt(3) },
        { type: 'login_prompt_shown', day: '2026-12-07', events: BigInt(2) },
        { type: 'compat_free.counselor_cta', day: '2026-12-09', events: 1 },
        // 기간 밖(거친 하한에 걸린 날) — 버린다.
        { type: 'login_prompt_shown', day: '2026-12-01', events: 9 },
      ])
      .mockResolvedValueOnce([
        { type: 'login_prompt_shown', people: BigInt(4) },
        { type: 'compat_free.counselor_cta', people: 1 },
      ])
    const db = { $queryRaw: queryRaw, $executeRawUnsafe: vi.fn() }
    const out = await loadFunnelEventDaily(db, { days: 3, now })

    expect(out.timeZone).toBe('America/New_York')
    expect(out.today).toBe('2026-12-09')
    expect(out.days).toEqual(['2026-12-09', '2026-12-08', '2026-12-07'])
    const login = out.types.find((t) => t.type === 'login_prompt_shown')!
    expect(login).toEqual({
      type: 'login_prompt_shown',
      total: 5,
      people: 4,
      byDay: { '2026-12-09': 3, '2026-12-08': 0, '2026-12-07': 2 },
    })
    expect(out.types.find((t) => t.type === 'compat_free.counselor_cta')?.total).toBe(1)
    expect(out.notReady).toBeUndefined()
  })

  it('self-heals a missing table and reports notReady=false with empty data', async () => {
    const db = {
      $queryRaw: vi.fn().mockRejectedValue(missingTable()),
      $executeRawUnsafe: vi.fn(async () => 0),
    }
    const out = await loadFunnelEventDaily(db, { days: 7, now })
    expect(out.types).toEqual([])
    expect(out.days).toHaveLength(7)
    expect(out.notReady).toBe(false)
    expect(db.$executeRawUnsafe).toHaveBeenCalled()
  })

  it('rethrows unrelated query errors', async () => {
    const db = {
      $queryRaw: vi.fn().mockRejectedValue(new Error('syntax error')),
      $executeRawUnsafe: vi.fn(),
    }
    await expect(loadFunnelEventDaily(db, { days: 7, now })).rejects.toThrow('syntax error')
  })
})

describe('DDL parity (migration · schema-verify · runtime self-heal)', () => {
  const read = (p: string) => readFileSync(path.join(process.cwd(), p), 'utf8')
  const cols = (sql: string) =>
    [...sql.matchAll(/^\s*"(\w+)" (TEXT|TIMESTAMP\(3\)|JSONB)/gm)].map((m) => `${m[1]}:${m[2]}`)

  it('creates the same columns and indexes everywhere', () => {
    const migration = read('prisma/migrations/20261210114000_funnel_event/migration.sql')
    const verify = read('scripts/prisma-schema-verify.js')
    const runtime = FUNNEL_EVENT_DDL.join('\n')
    const expected = cols(runtime)
    expect(expected).toEqual([
      'id:TEXT',
      'createdAt:TIMESTAMP(3)',
      'type:TEXT',
      'visitorId:TEXT',
      'userId:TEXT',
      'path:TEXT',
      'source:TEXT',
      'meta:JSONB',
    ])
    expect(cols(migration)).toEqual(expected)
    const verifyBlock = verify.slice(verify.indexOf("table: 'FunnelEvent'"))
    expect(verifyBlock).toContain("migration: '20261210114000_funnel_event'")
    expect(cols(verifyBlock.slice(0, verifyBlock.indexOf('`,')))).toEqual(expected)
    for (const idx of ['FunnelEvent_createdAt_idx', 'FunnelEvent_type_createdAt_idx']) {
      expect(migration).toContain(idx)
      expect(runtime).toContain(idx)
      expect(verifyBlock).toContain(idx)
    }
    expect(read('prisma/schema.prisma')).toMatch(/model FunnelEvent \{/)
  })
})
