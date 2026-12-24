/**
 * AI 팀이 보는 다섯 숫자 — 온 사람 · 무료 결과를 본 사람 · 가입한 사람 · 결제 창을 연 사람 · 산 사람.
 *
 * 세 기간을 한 번에 센다: 어제 하루, 최근 7일, 최근 28일. 하루와 기간은 다른 관리 화면과 같은
 * 한국시간 달력일이고(businessDay), 7일·28일은 오늘을 넣어 방문자 화면의 '7일'과 같은 숫자가 된다.
 * 온 사람 · 무료 결과 · 결제 창은 기록할 때 로봇·관리자·우리 기기가 이미 빠진다
 * (analytics/countedVisitor). 가입·결제는 개요·방문자 화면과 똑같이 세서 관리자의 시험도 들어 있다 —
 * 화면이 그렇게 말한다(words.ts HOW_WE_COUNT).
 *
 * 다섯은 따로 센 숫자다. 방문 표시는 날마다 바뀌고 가입·결제는 회원으로 세서, 빼거나 나누면 안 된다.
 *
 * 이 파일은 사람 수만 받는다. 이름·주소·질문·상담 글로 가는 길이 없고, 그 길이 생기면
 * tests/lib/team/imports.test.ts 가 막는다. DB 와 시각은 주입받는다.
 */

import { Prisma } from '@prisma/client'
import { DAY_MS, kstDayKey, kstStartOfDay, kstWindowStart } from '@/lib/admin/businessDay'
import { realUserWhere } from '@/lib/admin/realUser'
import {
  DAILY_CARD_EVENT,
  RESULT_VIEW_PATHS,
  RESULT_VIEW_VIRTUAL_PATHS,
} from '@/lib/analytics/resultView'
import type { FunnelEvent } from '@/lib/metrics/trackFunnel'
import type { FunnelEventType } from '@/lib/metrics/funnelEventTypes'

export const TEAM_NUMBERS = ['visitors', 'results', 'signups', 'checkouts', 'buyers'] as const
export type TeamNumber = (typeof TEAM_NUMBERS)[number]

/** 기간마다 사람 수. null = 읽지 못했다(0 이 아니다). */
export interface TeamCount {
  yesterday: number
  last7: number
  last28: number
}
export type TeamNumbers = Record<TeamNumber, TeamCount | null>

/** 쓰는 것만 — 사람 수를 세는 두 가지 방법뿐이다. */
export interface TeamDb {
  $queryRaw: <T = unknown>(query: Prisma.Sql) => PromiseLike<T>
  user: { count: (args: { where: Prisma.UserWhereInput }) => PromiseLike<number> }
}

/**
 * 결과를 봤다는 이벤트. 달력·2027 은 방문 비콘도 결과를 세지만(가상 경로), 회원이 저장한 생일로
 * 연 결과는 이 이벤트로만 남는다. 방문 표시가 같아서 둘 다 있어도 한 사람이다.
 */
const RESULT_EVENTS = [
  'compat_free.report_viewed',
  'calendar.shown',
  'year.preview_view',
] as const satisfies readonly FunnelEvent[]

const CHECKOUT_EVENT: FunnelEventType = 'checkout_started'

/**
 * 띠 운세는 열면 바로 결과라 방문이 곧 결과다. 없는 띠의 주소(404)도 방문으로 남으므로 있는 주소만 적는다.
 * 띠 목록(fortune/zodiacDaily)은 계산 코드라 가져오지 않는다 — 같은지는 테스트가 본다.
 */
const FORTUNE_PATHS = [
  '/fortune',
  ...'rat ox tiger rabbit dragon snake horse sheep monkey rooster dog pig'
    .split(' ')
    .map((animal) => `/fortune/${animal}`),
]

/** 이 화면과 함께 세기 시작한 결과 — 오늘의 타로(DAILY_CARD_EVENT)도 그렇다. */
const NEW_RESULT_PATHS = [RESULT_VIEW_PATHS['/integrated-report'], RESULT_VIEW_PATHS['/destiny']]

interface Windows {
  today: Date
  yesterday: Date
  last7: Date
  last28: Date
}

export function teamWindows(now: Date): Windows {
  const today = kstStartOfDay(now)
  return {
    today,
    yesterday: new Date(today.getTime() - DAY_MS),
    last7: kstWindowStart(7, now),
    last28: kstWindowStart(28, now),
  }
}

/** `people` 는 "who" 와 "createdAt" 두 칸만 있는 목록이다. 서로 다른 "who" 를 기간마다 센다. */
async function countDistinct(db: TeamDb, w: Windows, people: Prisma.Sql): Promise<TeamCount> {
  const [row] = await db.$queryRaw<Array<Record<keyof TeamCount, bigint | number>>>(Prisma.sql`
    SELECT
      COUNT(DISTINCT "who") FILTER (WHERE "createdAt" >= ${w.yesterday} AND "createdAt" < ${w.today}) AS "yesterday",
      COUNT(DISTINCT "who") FILTER (WHERE "createdAt" >= ${w.last7}) AS "last7",
      COUNT(DISTINCT "who") AS "last28"
    FROM (${people}) AS "people"
  `)
  // 숫자가 안 왔으면 0 이 아니라 "못 읽었다"다.
  if (!row) throw new Error('no answer')
  return {
    yesterday: Number(row.yesterday),
    last7: Number(row.last7),
    last28: Number(row.last28),
  }
}

function visitors(db: TeamDb, w: Windows): Promise<TeamCount> {
  return countDistinct(
    db,
    w,
    Prisma.sql`
      SELECT "visitorId" AS "who", "createdAt" FROM "PageView" WHERE "createdAt" >= ${w.last28}`
  )
}

function results(db: TeamDb, w: Windows): Promise<TeamCount> {
  return countDistinct(
    db,
    w,
    Prisma.sql`
      SELECT "visitorId" AS "who", "createdAt" FROM "PageView"
      WHERE "createdAt" >= ${w.last28}
        AND "path" IN (${Prisma.join([...RESULT_VIEW_VIRTUAL_PATHS, ...FORTUNE_PATHS])})
      UNION ALL
      SELECT "visitorId" AS "who", "createdAt" FROM "FunnelEvent"
      WHERE "createdAt" >= ${w.last28}
        AND "type" IN (${Prisma.join([...RESULT_EVENTS, DAILY_CARD_EVENT])})`
  )
}

async function signups(db: TeamDb, w: Windows): Promise<TeamCount> {
  const count = (createdAt: Prisma.DateTimeFilter) =>
    db.user.count({ where: { AND: [realUserWhere, { createdAt }] } })
  return {
    yesterday: await count({ gte: w.yesterday, lt: w.today }),
    last7: await count({ gte: w.last7 }),
    last28: await count({ gte: w.last28 }),
  }
}

/** 결제 창은 로그인해야 열린다 — 회원으로 세고, 회원 표시가 없을 때만 방문 표시로 센다. */
function checkouts(db: TeamDb, w: Windows): Promise<TeamCount> {
  return countDistinct(
    db,
    w,
    Prisma.sql`
      SELECT COALESCE("userId", "visitorId") AS "who", "createdAt" FROM "FunnelEvent"
      WHERE "createdAt" >= ${w.last28} AND "type" = ${CHECKOUT_EVENT}`
  )
}

/** Stripe 로 낸 사람. 나중에 환불한 사람도 들어 있다(개요 화면의 결제 유저와 같다). */
function buyers(db: TeamDb, w: Windows): Promise<TeamCount> {
  return countDistinct(
    db,
    w,
    Prisma.sql`
      SELECT "userId" AS "who", "createdAt" FROM "BonusCreditPurchase"
      WHERE "createdAt" >= ${w.last28} AND "stripePaymentId" IS NOT NULL`
  )
}

const SOURCES: Record<TeamNumber, (db: TeamDb, w: Windows) => Promise<TeamCount>> = {
  visitors,
  results,
  signups,
  checkouts,
  buyers,
}

/**
 * 다섯 숫자를 하나씩 읽는다(연결을 한꺼번에 빌리지 않게). 하나를 못 읽어도 나머지는 그대로 온다.
 * `onFail` 은 무엇을 왜 못 읽었는지 남길 곳이다. true 를 돌려주면 DB 가 통째로 안 되는 것이라 나머지는
 * 묻지 않는다 — 묻는 것마다 연결 시간 제한을 다 기다리게 된다.
 */
export async function loadTeamNumbers(
  db: TeamDb,
  now: Date = new Date(),
  onFail?: (which: TeamNumber, err: unknown) => boolean | void
): Promise<TeamNumbers> {
  const w = teamWindows(now)
  const out: TeamNumbers = {
    visitors: null,
    results: null,
    signups: null,
    checkouts: null,
    buyers: null,
  }
  for (const which of TEAM_NUMBERS) {
    try {
      out[which] = await SOURCES[which](db, w)
    } catch (err) {
      if (onFail?.(which, err)) break
    }
  }
  return out
}

/** 지금 방법으로 세기 시작한 날 — `days` 는 그날을 1 로 센 오늘의 날수(한국시간). */
export interface Counting {
  /** 'YYYY-MM-DD' */
  since: string
  days: number
}

/**
 * 지금 방법으로 센 첫 기록. 올린 날을 따로 적어 두지 않고, 예전에는 세지 않던 결과가 처음 남은
 * 때로 안다. 아직 하나도 없으면 null.
 */
export async function countedSince(db: TeamDb): Promise<Date | null> {
  const [row] = await db.$queryRaw<Array<{ since: Date | null }>>(Prisma.sql`
    SELECT LEAST(
      (SELECT MIN("createdAt") FROM "PageView" WHERE "path" IN (${Prisma.join(NEW_RESULT_PATHS)})),
      (SELECT MIN("createdAt") FROM "FunnelEvent" WHERE "type" = ${DAILY_CARD_EVENT})
    ) AS "since"
  `)
  return row?.since ?? null
}

export function countingFrom(since: Date | null, now: Date): Counting | null {
  if (!since) return null
  const days = (kstStartOfDay(now).getTime() - kstStartOfDay(since).getTime()) / DAY_MS + 1
  return { since: kstDayKey(since), days }
}
