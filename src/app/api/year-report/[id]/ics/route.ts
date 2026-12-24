/**
 * GET /api/year-report/[id]/ics?ref=<ref>|all — 내 v3 신년 리포트의 달력 파일(.ics).
 * GET /api/year-report/[id]/ics?ref=all&for=<single|with|young> — 새 리포트(v4 · v5)의 표시한 날 전부.
 *
 * - ref: 'all'(표시한 날 전부 — 생일 빼고 — + 만나는 구간 + your call 구간, 파일 하나) 또는 엔진
 *   ref 하나(kdNN · end · cvN · dvN). 일정은 화면 모델(buildYearCalendarView)이 만든 그대로 —
 *   화면의 버튼과 같은 UID(리포트 id + ref) · 날짜 · 글. 날과 구간은 종일, 입춘 · 해 끝만 UTC 시각.
 * - 생일은 파일에 없다(ref 를 직접 줘도 404). 설명에는 출생 값(생년월일 · 시각 · 장소 · tz)이 없다.
 * - 저장된 엔진 달력을 읽을 뿐 엔진 · 모델을 다시 돌리지 않는다. 과금 없음. 판매 플래그와 무관
 *   (산 사람은 판매가 끝나도 받는다).
 * - 로그인 필수 · 사용자 rate limit(withApiMiddleware). 남의 리포트 · 없는 리포트 · v3 가 아닌
 *   저장본 → 404(존재를 드러내지 않는다). 완성 전 → 409.
 * - 휴대폰(iOS Safari)에서 링크로 열면 캘린더의 "추가" 화면이 뜨게 text/calendar 로 보낸다.
 */
import { NextRequest, NextResponse } from 'next/server'
import { withApiMiddleware, createAuthenticatedGuard, type ApiContext } from '@/lib/api/middleware'
import { logger } from '@/lib/logger'
import { enabledLocale } from '@/i18n/localeSwitch'
import { findForOwner } from '@/lib/destiny/yearReport/store'
import { parseYearReportContent } from '@/lib/destiny/yearReport/reportSchema'
import { buildYearCalendarView, pickYearCalendarIcs } from '@/lib/destiny/yearReport/calendarView'
import { buildIcs } from '@/lib/destiny/yearReport/ics'
import { calendarEvents } from '@/lib/destiny/twoReports/calendarFile'
import { versionToOpen } from '@/lib/destiny/twoReports/openVersion'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: Promise<{ id: string }> }

/** cuid 모양만 — 임의 문자열로 DB 를 두드리지 않게. */
const ID_RE = /^[a-z0-9]{12,40}$/i
/** 'all' 또는 엔진 ref(kd04 · end · cv1 · dv2). */
const REF_RE = /^[a-z0-9]{1,16}$/i
/** 헤더에 그대로 넣는 파일 이름 — 화면 모델이 만든 모양만. */
const FILE_RE = /^[a-z0-9-]{1,80}\.ics$/

const json = (body: Record<string, unknown>, status: number) => NextResponse.json(body, { status })

const calendarFile = (body: string, name: string) =>
  new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })

export async function GET(request: NextRequest, routeContext: RouteContext) {
  const { id } = await routeContext.params

  const handler = withApiMiddleware(
    async (req: NextRequest, context: ApiContext) => {
      const userId = context.userId
      if (!userId) return json({ error: 'not_authenticated' }, 401)
      if (!ID_RE.test(id)) return json({ error: 'not_found' }, 404)
      const { searchParams } = new URL(req.url)
      const ref = searchParams.get('ref') ?? ''
      if (!REF_RE.test(ref)) return json({ error: 'bad_ref' }, 400)

      const rec = await findForOwner(id, userId)
      if (!rec) return json({ error: 'not_found' }, 404)
      if (rec.status !== 'completed') return json({ error: 'not_ready' }, 409)
      const parsed = parseYearReportContent(rec.content)
      // 화면(/year-report/[id])과 같은 언어 — 로케일 스위치를 거친 요청 로케일. 글이 다른 언어로
      // 쓰였으면 템플릿 글(화면과 같은 규칙).
      const lang = enabledLocale(context.locale)
      if (parsed.kind === 'v4') {
        const { report, answer, ai } = parsed
        const shown = versionToOpen(report, answer, searchParams.get('for'))
        const version = shown && report.versions[shown]
        if (ref !== 'all' || !version) return json({ error: 'not_found' }, 404)
        // AI 가 쓴 글이 화면에 열리는 언어 · 버전이면, 그 글만 부르는 날도 파일에 넣는다(달력 칸과 같다).
        const more = ai && ai.lang === lang && ai.version === shown ? ai.days : []
        const stamp = `${report.madeOn.replace(/-/g, '')}T000000Z`
        return calendarFile(
          buildIcs(calendarEvents(rec.id, version, lang, more), stamp),
          `destinypal-${report.year}.ics`
        )
      }
      if (parsed.kind !== 'v3') return json({ error: 'not_found' }, 404)
      let body: string
      let name: string
      try {
        const view = buildYearCalendarView({
          calendar: parsed.calendar,
          text: parsed.lang === lang ? parsed.text : null,
          lang,
          uidBase: rec.id,
        })
        const file = pickYearCalendarIcs(view, ref)
        if (!file) return json({ error: 'not_found' }, 404)
        body = buildIcs(file.events, view.files.stamp)
        name = FILE_RE.test(file.name) ? file.name : 'destinypal-calendar.ics'
      } catch (err) {
        // 출생 값 · 글은 남기지 않는다 — id 와 오류 메시지만.
        logger.error('[year-report/ics] build failed', {
          reportId: id,
          err: err instanceof Error ? err.message : String(err),
        })
        return json({ error: 'ics_failed' }, 500)
      }

      return calendarFile(body, name)
    },
    createAuthenticatedGuard({ route: '/api/year-report/ics', limit: 30, windowSeconds: 60 })
  )

  return handler(request)
}
