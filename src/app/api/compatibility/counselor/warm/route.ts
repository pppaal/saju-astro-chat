/**
 * 궁합 상담사의 표를 미리 센다 — 두 사람이 정해져 상담창이 열리면 한 번 부른다. 답하는 라우트와 같은 값으로
 * ensureCoupleSheet 를 돌려 같은 자리에 저장해 두어, 첫 질문이 표를 세는 몇 초를 기다리지 않는다(운명상담사의
 * /api/counselor/warm 과 같은 규칙). 크레딧과 모델은 쓰지 않고, 이름은 받지 않는다. 실패해도 답하는 라우트가 다시 센다.
 */
import { NextRequest, NextResponse } from 'next/server'
import { createAuthenticatedGuard, initializeApiContext } from '@/lib/api/middleware'
import { compatibilityCounselorRequestSchema } from '@/lib/api/zodValidation'
import { ensureCoupleSheet } from '@/lib/compatibility/coupleSheetStore'
import { counselorForm, usesSheet } from '@/lib/config/counselorForm'
import { resolveViewerTimezone } from '@/lib/datetime/resolveTimezone'
import { resolveCounselorLang, resolveCounselorSources } from '@/lib/destiny/counselorRequest'
import { enforceBodySize } from '@/lib/http'
import { logger } from '@/lib/logger'
import { buildPersonSeed } from '../routeSupport'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const answer = (ok: boolean, status = 200) => NextResponse.json({ ok }, { status })

export async function POST(req: NextRequest) {
  const { error } = await initializeApiContext(
    req,
    createAuthenticatedGuard({
      route: 'compatibility-counselor-warm',
      limit: 12,
      windowSeconds: 60,
      requireCredits: false,
    })
  )
  if (error) return error
  const tooLarge = enforceBodySize(req, 64 * 1024)
  if (tooLarge) return tooLarge

  const parsed = compatibilityCounselorRequestSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return answer(false, 400)
  const { persons, userTimezone } = parsed.data
  const [a, b] = persons.map((p) => buildPersonSeed(p))
  // 날짜나 출생 시간대를 알 수 없는 사람은 답하는 라우트도 받지 않는다.
  if (!a || !b) return answer(false, 422)
  if (!usesSheet(counselorForm())) return answer(true)
  try {
    await ensureCoupleSheet({
      seeds: [a, b],
      viewerTz: resolveViewerTimezone(
        { viewerTimezone: userTimezone, birth: { timezone: a.timeZone } },
        { context: 'compatibility-counselor' }
      ),
      now: new Date(),
      lang: resolveCounselorLang(parsed.data, req),
      sources: resolveCounselorSources(parsed.data),
      withAstro: process.env.NODE_ENV !== 'test',
      relation: persons[1].relation,
      texts: [],
    })
    return answer(true)
  } catch (err) {
    logger.warn('[compatibility/counselor/warm] failed', {
      err: err instanceof Error ? err.message : String(err),
    })
    return answer(false)
  }
}
