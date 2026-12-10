/**
 * FunnelEvent 저장·집계 (서버 전용).
 *
 * 결제 길목 이벤트(funnelEventTypes.ts)와 무료 퍼널 비콘(trackFunnel 의 'x.y' 이벤트)을
 * 한 테이블에 쌓는다. 예전엔 무료 퍼널 비콘이 서버 인메모리 카운터(recordCounter)에만
 * 남아 재시작마다 사라졌고, 결제 길목 단계는 아예 기록되지 않았다.
 *
 * self-heal: 마이그레이션이 phantom-apply 로 빠진 DB 에서도 이벤트를 잃지 않도록,
 * 테이블이 없으면(P2021/42P01) 라이브 커넥션으로 CREATE TABLE IF NOT EXISTS 를 한 번
 * 실행하고(프로세스당 1회, 동시 요청은 같은 Promise 공유) 재시도한다. 같은 DDL 이
 * prisma/migrations/20261210114000_funnel_event 와 scripts/prisma-schema-verify.js 에 있다.
 *
 * 집계는 미국 동부(America/New_York) 달력일 — 어드민 방문자 화면의 출처별 방문과 같은 경계.
 * 모든 함수는 db·now 를 주입받는다(테스트에서 시각 고정).
 */

import { Prisma } from '@prisma/client'
import { recentSocialDayKeys, socialDayKey, SOCIAL_DAY_TIMEZONE } from '@/lib/social/dayKey'
import { logger } from '@/lib/logger'

export const FUNNEL_EVENT_DDL = [
  `CREATE TABLE IF NOT EXISTS "FunnelEvent" (
     "id" TEXT NOT NULL,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "type" TEXT NOT NULL,
     "visitorId" TEXT,
     "userId" TEXT,
     "path" TEXT,
     "source" TEXT,
     "meta" JSONB,
     CONSTRAINT "FunnelEvent_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE INDEX IF NOT EXISTS "FunnelEvent_createdAt_idx" ON "FunnelEvent"("createdAt")`,
  `CREATE INDEX IF NOT EXISTS "FunnelEvent_type_createdAt_idx" ON "FunnelEvent"("type", "createdAt")`,
]

export interface FunnelEventRow {
  type: string
  visitorId?: string | null
  userId?: string | null
  path?: string | null
  source?: string | null
  meta?: Record<string, string> | null
}

type WriteClient = {
  funnelEvent: {
    create: (args: {
      data: Prisma.FunnelEventCreateInput
      select: { id: true }
    }) => PromiseLike<unknown>
  }
  $executeRawUnsafe: (query: string) => PromiseLike<unknown>
}
type ReadClient = {
  $queryRaw: <T = unknown>(query: Prisma.Sql) => PromiseLike<T>
  $executeRawUnsafe: (query: string) => PromiseLike<unknown>
}

/** 테이블 자체가 없음(마이그레이션 전/phantom-apply). */
export function isMissingTableError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code
  if (code === 'P2021' || code === '42P01') return true
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /relation .* does not exist|table .* does not exist/i.test(msg)
}

let healPromise: Promise<boolean> | null = null

/** CREATE TABLE IF NOT EXISTS — 프로세스당 1회(성공 시). 실패하면 다음 호출이 다시 시도. */
export function ensureFunnelEventTable(db: {
  $executeRawUnsafe: (q: string) => PromiseLike<unknown>
}): Promise<boolean> {
  if (!healPromise) {
    healPromise = (async () => {
      try {
        for (const stmt of FUNNEL_EVENT_DDL) await db.$executeRawUnsafe(stmt)
        logger.warn('[funnelEvent] table missing — self-heal created it')
        return true
      } catch (err) {
        logger.error('[funnelEvent] self-heal failed', { code: (err as { code?: string })?.code })
        healPromise = null
        return false
      }
    })()
  }
  return healPromise
}

/** 테스트 전용 — self-heal 메모 초기화. */
export function __resetFunnelEventHealForTests(): void {
  healPromise = null
}

/** pathname 만, 200자 제한. 쿼리·해시는 버린다(생년월일 등이 실릴 수 있음). */
export function sanitizeEventPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return null
  const path = raw.split('?')[0].split('#')[0].slice(0, 200)
  return path || null
}

/**
 * 이벤트 1건 저장. best-effort — 실패해도 throw 하지 않고 false.
 * 테이블이 없으면 self-heal 후 한 번 재시도.
 */
export async function recordFunnelEvent(db: WriteClient, row: FunnelEventRow): Promise<boolean> {
  const data: Prisma.FunnelEventCreateInput = {
    type: row.type,
    visitorId: row.visitorId ?? null,
    userId: row.userId ?? null,
    path: row.path ?? null,
    source: row.source ?? null,
    ...(row.meta && Object.keys(row.meta).length > 0 ? { meta: row.meta } : {}),
  }
  try {
    await db.funnelEvent.create({ data, select: { id: true } })
    return true
  } catch (err) {
    if (isMissingTableError(err) && (await ensureFunnelEventTable(db))) {
      try {
        await db.funnelEvent.create({ data, select: { id: true } })
        return true
      } catch (retryErr) {
        err = retryErr
      }
    }
    logger.warn('[funnelEvent] write skipped', { code: (err as { code?: string })?.code })
    return false
  }
}

// ── 집계 ────────────────────────────────────────────────────────────────

export interface FunnelEventTypeStats {
  type: string
  /** 기간 내 건수. */
  total: number
  /** 기간 내 사람 수(로그인 userId, 없으면 일별 visitorId). */
  people: number
  /** ET 날짜 키 → 건수. 없는 날은 0. */
  byDay: Record<string, number>
}

export interface FunnelEventDaily {
  timeZone: string
  /** 오늘(ET) 날짜 키. */
  today: string
  /** 기간의 ET 날짜 키 — 최신순. */
  days: string[]
  types: FunnelEventTypeStats[]
  /** 테이블이 없어 방금 만들었거나 만들지 못함 — 화면은 '준비 중'. */
  notReady?: boolean
}

const num = (v: unknown): number => (typeof v === 'bigint' ? Number(v) : Number(v ?? 0))

/** ET 하루 키 SQL — "createdAt"(UTC 저장) → America/New_York 날짜. */
function etDaySql(): Prisma.Sql {
  return Prisma.sql`to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${SOCIAL_DAY_TIMEZONE}::text, 'YYYY-MM-DD')`
}

/** 최근 N개 ET 날짜의 유형별 일별 건수 + 기간 사람 수. */
export async function loadFunnelEventDaily(
  db: ReadClient,
  opts: { days: number; now: Date }
): Promise<FunnelEventDaily> {
  const n = Math.min(Math.max(1, Math.floor(opts.days)), 365)
  const days = recentSocialDayKeys(n, opts.now)
  const today = socialDayKey(opts.now)
  const fromDay = days[days.length - 1]
  // ET 자정은 같은 날짜의 UTC 04·05시 — 그 날짜의 UTC 00:00 을 하한으로 잡으면 항상 넉넉하다
  // (인덱스용 거친 하한). 정확한 경계는 날짜 키로 자른다.
  const coarseSince = new Date(`${fromDay}T00:00:00.000Z`)

  const base: FunnelEventDaily = { timeZone: SOCIAL_DAY_TIMEZONE, today, days, types: [] }

  let dayRows: Array<Record<string, unknown>>
  let peopleRows: Array<Record<string, unknown>>
  try {
    ;[dayRows, peopleRows] = await Promise.all([
      db.$queryRaw<Array<Record<string, unknown>>>(Prisma.sql`
        SELECT "type", ${etDaySql()} AS day, COUNT(*) AS events
        FROM "FunnelEvent"
        WHERE "createdAt" >= ${coarseSince} AND ${etDaySql()} >= ${fromDay}
        GROUP BY 1, 2
      `),
      db.$queryRaw<Array<Record<string, unknown>>>(Prisma.sql`
        SELECT "type", COUNT(DISTINCT COALESCE("userId", "visitorId")) AS people
        FROM "FunnelEvent"
        WHERE "createdAt" >= ${coarseSince} AND ${etDaySql()} >= ${fromDay}
        GROUP BY 1
      `),
    ])
  } catch (err) {
    if (isMissingTableError(err)) {
      const healed = await ensureFunnelEventTable(db)
      return { ...base, notReady: !healed }
    }
    throw err
  }

  const byType = new Map<string, FunnelEventTypeStats>()
  const statsFor = (type: string): FunnelEventTypeStats => {
    let s = byType.get(type)
    if (!s) {
      s = { type, total: 0, people: 0, byDay: Object.fromEntries(days.map((d) => [d, 0])) }
      byType.set(type, s)
    }
    return s
  }
  const daySet = new Set(days)
  for (const r of dayRows) {
    const day = String(r.day)
    if (!daySet.has(day)) continue
    const s = statsFor(String(r.type))
    const c = num(r.events)
    s.byDay[day] += c
    s.total += c
  }
  for (const r of peopleRows) {
    const t = String(r.type)
    if (byType.has(t)) statsFor(t).people = num(r.people)
  }
  return { ...base, types: [...byType.values()].sort((a, b) => a.type.localeCompare(b.type)) }
}
