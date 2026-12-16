// src/lib/social/clicks.ts
//
// 소셜에서 온 방문(링크 클릭) 집계 — 학습(learn.ts)의 <clicks> 블록용.
// PageView 중 utmSource 가 threads·instagram 인 행만, 지난 14일, (source · medium · campaign)
// 별 건수와 그 건수가 나온 날 수만 센다. id·방문자 해시·IP·경로 같은 개별 값은 싣지 않는다.
// 서버 전용. 읽기 실패 ⇒ null (학습은 <clicks> 없이 그대로).

import { logger } from '@/lib/logger'
import { socialDayKey } from './dayKey'

export const CLICKS_WINDOW_DAYS = 14
export const SOCIAL_CLICK_SOURCES = ['threads', 'instagram'] as const
/** 블록 줄 수 상한 — 프롬프트를 짧게. */
export const CLICKS_MAX_LINES = 24
/** 읽는 행 수 상한 — 소셜 유입은 하루 수십 건 수준이라 넉넉하다. */
const CLICKS_MAX_ROWS = 20_000

export interface SocialClickInput {
  createdAt: Date
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
}

export interface SocialClickGroup {
  source: (typeof SOCIAL_CLICK_SOURCES)[number]
  medium: string
  campaign: string
  /** 방문 수 */
  count: number
  /** 방문이 있었던 소셜 하루(ET) 수 */
  days: number
}

const TOKEN_RE = /^[a-z0-9_.-]{1,64}$/

function token(v: string | null): string {
  const t = (v ?? '').trim().toLowerCase()
  return TOKEN_RE.test(t) ? t : '-'
}

/**
 * 순수 집계 — 소셜 출처(threads·instagram)가 아닌 행은 버린다. 건수 내림차순, 같으면 키 순.
 */
export function aggregateSocialClicks(rows: readonly SocialClickInput[]): SocialClickGroup[] {
  const groups = new Map<string, { g: SocialClickGroup; days: Set<string> }>()
  for (const r of rows) {
    const source = token(r.utmSource)
    if (!(SOCIAL_CLICK_SOURCES as readonly string[]).includes(source)) continue
    const medium = token(r.utmMedium)
    const campaign = token(r.utmCampaign)
    const key = `${source}|${medium}|${campaign}`
    let entry = groups.get(key)
    if (!entry) {
      entry = {
        g: {
          source: source as SocialClickGroup['source'],
          medium,
          campaign,
          count: 0,
          days: 0,
        },
        days: new Set(),
      }
      groups.set(key, entry)
    }
    entry.g.count += 1
    if (r.createdAt instanceof Date && Number.isFinite(r.createdAt.getTime())) {
      entry.days.add(socialDayKey(r.createdAt))
    }
  }
  return [...groups.values()]
    .map(({ g, days }) => ({ ...g, days: days.size }))
    .sort((a, b) =>
      b.count !== a.count
        ? b.count - a.count
        : `${a.source}|${a.medium}|${a.campaign}` < `${b.source}|${b.medium}|${b.campaign}`
          ? -1
          : 1
    )
}

/** <clicks> 블록 줄 — 건수만. 집계가 비면 한 줄로 "없음". */
export function renderClickLines(groups: readonly SocialClickGroup[]): string[] {
  if (groups.length === 0) return ['no visits from threads or instagram links in the window.']
  const total = groups.reduce((s, g) => s + g.count, 0)
  return [
    `visits from social links in the last ${CLICKS_WINDOW_DAYS} days: ${total}`,
    ...groups
      .slice(0, CLICKS_MAX_LINES - 1)
      .map(
        (g) =>
          `source=${g.source} medium=${g.medium} campaign=${g.campaign}: ${g.count} visits on ${g.days} day(s)`
      ),
  ]
}

/** 지난 14일 소셜 유입 집계 (읽기 실패 ⇒ null). */
export async function readSocialClicks(now: Date = new Date()): Promise<SocialClickGroup[] | null> {
  try {
    const { prisma } = await import('@/lib/db/prisma')
    const since = new Date(now.getTime() - CLICKS_WINDOW_DAYS * 86_400_000)
    const rows = await prisma.pageView.findMany({
      where: {
        createdAt: { gte: since, lte: now },
        utmSource: { in: [...SOCIAL_CLICK_SOURCES] },
      },
      select: { createdAt: true, utmSource: true, utmMedium: true, utmCampaign: true },
      take: CLICKS_MAX_ROWS,
    })
    return aggregateSocialClicks(rows)
  } catch (error) {
    logger.warn('[social/clicks] page views unavailable', {
      error: error instanceof Error ? error.message : 'unknown',
    })
    return null
  }
}
