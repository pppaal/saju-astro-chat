/**
 * Anonymous Visit Beacon
 *
 * POST /api/track/visit  { path, referrer, utm_source?, utm_medium?, utm_campaign? }
 *
 * 비로그인 방문자까지 포함한 1st-party 트래픽 로그. 클라이언트(VisitorBeacon)가
 * 페이지 전환마다 호출한다. visitorId 는 "일별 회전 해시"
 * (sha256(UTC날짜 + ip + userAgent + salt)) — 원본 IP/UA 를 저장하지 않고
 * 같은 날 같은 방문자만 묶을 수 있어 개인 식별 불가 + 쿠키 불필요.
 * 동의 배너와 무관한 익명 집계.
 *
 * 출처: 링크 꼬리표(utm_source/medium/campaign — 허용 문자만·최대 64자, analytics/utm.ts)
 * 와 소셜 앱 인앱 브라우저 표시(inApp: instagram/threads/facebook/none — UA 토큰,
 * detectSocialInApp)를 함께 남긴다. 인앱 웹뷰는 referrer 가 비어 '직접 방문'으로
 * 잡히던 소셜 유입을 구분하려는 것. 원본 UA 는 여전히 저장하지 않는다.
 */

import { NextRequest } from 'next/server'
import { createHash } from 'crypto'
import { z } from 'zod'
import {
  withApiMiddleware,
  createSimpleGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { sanitizeUtmFields, type UtmFields } from '@/lib/analytics/utm'
import { detectSocialInApp, type SocialInAppFlag } from '@/lib/auth/detectInAppBrowser'
import { isMissingColumnError } from '@/lib/admin/visitSourceBreakdown'

export const dynamic = 'force-dynamic'

// 비콘 바디 — { path?, referrer?, utm_* ? } 모두 선택. 핸들러가 sanitizePath /
// referrerHost 로 한 번 더 정제하므로 여기선 타입만 검증하고, 형식이 어긋나면
// 조용히 skip(200) 으로 흡수한다(기존 best-effort 동작 유지). utm_* 는 형식이 틀려도
// 페이지뷰를 버리지 않도록 unknown 으로 받고 sanitizeUtmFields 가 문자열만 남긴다.
const visitBeaconSchema = z
  .object({
    path: z.string().optional(),
    referrer: z.string().optional(),
    utm_source: z.unknown().optional(),
    utm_medium: z.unknown().optional(),
    utm_campaign: z.unknown().optional(),
  })
  .partial()

type PageViewBase = {
  visitorId: string
  path: string
  referrerHost: string | null
  isLoggedIn: boolean
  userId: string | null
  country: string | null
  device: string
}
type PageViewSource = UtmFields & { inApp: SocialInAppFlag }

// select:{id} — RETURNING 을 id 로 좁혀, 출처 컬럼이 아직 없는 DB(마이그레이션 전)에서도
// 옛 컬럼만의 재시도 INSERT 가 성공하게 한다.
function createPageView(data: PageViewBase | (PageViewBase & PageViewSource)): Promise<unknown> {
  return prisma.pageView.create({ data, select: { id: true } })
}

const SALT = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || 'destinypal-pageview-salt'

// 일별 회전 익명 해시 — 날짜가 바뀌면 같은 사람도 다른 해시가 된다.
function dailyVisitorHash(ip: string, userAgent: string): string {
  const dayUtc = new Date().toISOString().slice(0, 10) // YYYY-MM-DD
  return createHash('sha256')
    .update(`${dayUtc}|${ip}|${userAgent}|${SALT}`)
    .digest('hex')
    .slice(0, 32)
}

function coarseDevice(ua: string): string {
  const s = ua.toLowerCase()
  if (/bot|crawl|spider|slurp|bingpreview|facebookexternalhit/.test(s)) return 'bot'
  if (/ipad|tablet|kindle|playbook/.test(s)) return 'tablet'
  if (/mobi|iphone|android.*mobile|phone/.test(s)) return 'mobile'
  return 'desktop'
}

// pathname 만 보관 — 쿼리스트링/해시 제거, 길이 제한. /api·/admin·정적 자원 제외.
function sanitizePath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return null
  const path = raw.split('?')[0].split('#')[0].slice(0, 200)
  if (path.startsWith('/api/') || path.startsWith('/admin')) return null
  if (/\.(png|jpg|jpeg|svg|ico|css|js|map|woff2?|txt|xml|json)$/i.test(path)) return null
  return path
}

function referrerHost(raw: unknown, selfHost: string | null): string | null {
  if (typeof raw !== 'string' || !raw) return null
  try {
    const host = new URL(raw).hostname
    if (selfHost && host === selfHost) return null // 내부 이동은 외부 유입 아님
    return host.slice(0, 120)
  } catch {
    return null
  }
}

export const POST = withApiMiddleware(
  async (req: NextRequest, context: ApiContext) => {
    try {
      const rawBody = await req.json().catch(() => ({}))
      const parsed = visitBeaconSchema.safeParse(rawBody)
      // 형식 불일치(예: path 가 숫자)도 사용자 페이지에 영향 주면 안 되므로
      // 422 대신 skip(200) 으로 흡수 — 기존 best-effort 비콘 동작 유지.
      if (!parsed.success) return apiSuccess({ skipped: true } as Record<string, unknown>)
      const body = parsed.data
      const path = sanitizePath(body.path)
      if (!path) return apiSuccess({ skipped: true } as Record<string, unknown>)

      const ua = req.headers.get('user-agent') || ''
      const device = coarseDevice(ua)
      if (device === 'bot') return apiSuccess({ skipped: true } as Record<string, unknown>)

      const visitorId = dailyVisitorHash(context.ip || 'unknown', ua)
      const country = req.headers.get('x-vercel-ip-country') || null
      const selfHost = (() => {
        try {
          return new URL(req.url).hostname
        } catch {
          return null
        }
      })()

      const baseData: PageViewBase = {
        visitorId,
        path,
        referrerHost: referrerHost(body.referrer, selfHost),
        isLoggedIn: Boolean(context.userId),
        userId: context.userId ?? null,
        country: country ? country.slice(0, 8) : null,
        device,
      }
      // 출처 — 정제된 UTM 3개 + 소셜 앱 인앱 표시(UA 토큰만, 원본 UA 미저장).
      const sourceData: PageViewSource = {
        ...sanitizeUtmFields(body),
        inApp: detectSocialInApp(ua),
      }

      // 트래킹은 best-effort. DB 쓰기 실패(예: 배포 직후 PageView 테이블 부재)
      // 해도 사용자 페이지에 영향 주면 안 되므로 삼키고 200 으로 응답한다.
      try {
        await createPageView({ ...baseData, ...sourceData })
      } catch (dbErr) {
        let lastErr: unknown = dbErr
        // 출처 컬럼이 아직 없다(마이그레이션 phantom-apply) — 방문 자체는 잃지 않게
        // 옛 컬럼만으로 한 번 더. 컬럼은 schema-verify / 어드민 방문자 self-heal 이 만든다.
        if (isMissingColumnError(dbErr)) {
          try {
            await createPageView(baseData)
            logger.warn('[track/visit] source columns missing — recorded without source')
            return apiSuccess({ ok: true } as Record<string, unknown>)
          } catch (retryErr) {
            lastErr = retryErr
          }
        }
        logger.warn('[track/visit] db write skipped', {
          code: (lastErr as { code?: string })?.code,
        })
        return apiSuccess({ skipped: true } as Record<string, unknown>)
      }

      return apiSuccess({ ok: true } as Record<string, unknown>)
    } catch (err) {
      logger.warn('[track/visit] failed', { err })
      return apiError(ErrorCodes.INTERNAL_ERROR, 'track_failed')
    }
  },
  createSimpleGuard({ route: '/api/track/visit', limit: 240, windowSeconds: 60 })
)
