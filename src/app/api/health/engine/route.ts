/**
 * GET /api/health/engine — Swiss Ephemeris 가 이 배포에서 실제로 도는지.
 *
 * 2026-12 장애: 빌드 추적이 swisseph.node 를 빠뜨려 배포 함수에서 엔진이 통째로 죽었는데
 * (캘린더 · 인생 흐름 · 통합 리포트 · 신년 리포트), 밖에서 확인할 길이 없었다. 이 라우트는
 * 엔진 페이지와 같은 추적 규칙(next.config.ts ENGINE_TRACE_ROUTES)으로 묶여, 여기서 로드되면
 * 엔진 함수들도 같은 파일을 싣고 있다는 신호가 된다. 배포 직후 · 업타임 감시가 부른다.
 *
 * 공개 — 참/거짓과 짧은 사유만 싣는다(경로 · 오류 원문 · 비밀 · 개인정보 없음). 실패면 503.
 */
import { NextResponse } from 'next/server'
import { withApiMiddleware, createSimpleGuard } from '@/lib/api/middleware'
import { swissEphemerisHealth } from '@/lib/astrology/foundation/ephe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withApiMiddleware(
  async () => {
    const swissEphemeris = swissEphemerisHealth()
    return NextResponse.json(
      { ok: swissEphemeris.ok, swissEphemeris },
      {
        status: swissEphemeris.ok ? 200 : 503,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    )
  },
  createSimpleGuard({ route: '/api/health/engine', limit: 30, windowSeconds: 60 })
)
