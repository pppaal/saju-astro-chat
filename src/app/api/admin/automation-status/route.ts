// src/app/api/admin/automation-status/route.ts
//
// 자동화 통합 상태 — 각 자동화가 "지금 운영에서 켜졌는지"를 런타임 설정으로
// 판정해 한 번에 돌려준다. 비밀값 자체는 절대 노출하지 않고 boolean 만.
// /admin/automation 페이지가 이걸 표로 보여준다.
// 소셜 행(예산·초안·발행·답글·비주얼·학습)은 src/lib/social/status.ts 스냅샷에서 만든다
// — 어드민 소셜 패널과 같은 숫자. 시간은 소셜 하루 기준(미국 동부, ET).

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { moneyAlertsOff } from '@/lib/admin/adminAlert'
import { formatKstDateTime } from '@/lib/admin/formatKst'
import { prisma } from '@/lib/db/prisma'
import { MONEY_KINDS, MONEY_PARTS } from '@/lib/money/kinds'
import { readLastLook } from '@/lib/money/look'
import { countAdminDevices } from '@/lib/push/adminTargets'
import { getWebPush } from '@/lib/push/webPush'
import { isClaudeAvailable } from '@/lib/llm/claude'
import { autoPublishLocales, configuredPlatforms } from '@/lib/social/publish'
import { buildSocialStatus, type SocialStatus } from '@/lib/social/status'
import { logger } from '@/lib/logger'
import { isGithubAutofixConfigured } from '@/lib/ops/githubIssue'
import { sentryClientSecret } from '@/lib/ops/sentryWebhook'
import { readSales } from '@/lib/sales/store'
import type { SalesMode } from '@/lib/sales/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Health = 'on' | 'partial' | 'off'

interface AutomationStatus {
  id: string
  label: string
  kind: 'cron' | 'webhook' | 'manual'
  schedule?: string
  health: Health
  detail: string
}

const usd = (n: number) => `$${(Number.isFinite(n) ? n : 0).toFixed(2)}`
/** 매출 AI 가 쉬는 까닭. 'on' 이면 없음. */
const SALES_RESTS: Record<Exclude<SalesMode, 'on'>, string> = {
  stopped: '매출 AI 화면에서 멈춤',
  off: 'SALES_AI=off 로 꺼짐',
  no_store: 'Redis 응답 없음 — 분석·변경 안 함',
}
/** "12/10 09:00 ET" */
function etText(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? '00'
  return `${get('month')}/${get('day')} ${get('hour')}:${get('minute')} ET`
}

/** 소셜 행들 — 상태 스냅샷이 없으면(조회 실패) 전부 off + 사유. */
function socialRows(
  social: SocialStatus | null,
  gates: { cronSecret: boolean; claude: boolean; platforms: string[]; autoPublish: string[] }
): AutomationStatus[] {
  const unavailable = '상태 조회 실패 — Redis/로그 확인'
  const { cronSecret, claude, platforms, autoPublish } = gates
  const noCron = 'CRON_SECRET 미설정 — 크론 자체가 실행 거부'
  const mode = social?.budget.mode ?? 'off'
  const reason = social?.budget.reason ?? 'status_unavailable'

  // 예산 — full=on, lean=partial, off=off. 금액은 장부 기준(열린 예약 포함).
  const budgetRow: AutomationStatus = {
    id: 'social-llm-budget',
    label: '소셜 Claude 예산',
    kind: 'manual',
    health: !social ? 'off' : mode === 'full' ? 'on' : mode === 'lean' ? 'partial' : 'off',
    detail: !social
      ? unavailable
      : `${usd(social.budget.spentUsd)} / $${social.budget.budgetUsd} this month · 오늘 ${usd(
          social.budget.todaySpentUsd
        )} · ${mode}${reason !== 'ok' ? ` (${reason})` : ''}${
          social.budget.ledger === 'unavailable' ? ' · Redis 장부 불가' : ''
        }`,
  }

  const [draftH, draftD]: [Health, string] = !cronSecret
    ? ['off', noCron]
    : !claude
      ? ['off', 'Claude(ANTHROPIC) 키 미설정 — 초안 생성 불가']
      : !social
        ? ['off', unavailable]
        : mode === 'off'
          ? ['off', `예산 모드 off (${reason}) — Claude 초안 없음`]
          : mode === 'lean'
            ? [
                'partial',
                `lean (${reason}) — 후보 1개, 심사·비주얼 없음 · 오늘 초안 ${social.drafts.total}건`,
              ]
            : social.drafts.starved?.length
              ? [
                  'partial',
                  `오늘 초안 ${social.drafts.total}건 — 나갈 초안 없는 플랫폼: ${social.drafts.starved
                    .map((p) => (p === 'ig' ? 'IG' : 'Threads'))
                    .join(', ')} (보류로 비었음)`,
                ]
              : [
                  'on',
                  `오늘 초안 ${social.drafts.total}건 (A ${social.drafts.byAngle.A} · B ${social.drafts.byAngle.B})`,
                ]

  const publishOn = platforms.length > 0 && autoPublish.length > 0
  const sched = social?.schedule
  const forfeitNote =
    sched && sched.threadsForfeited + sched.igForfeited > 0
      ? ` · 정지로 건너뜀 ${sched.threadsForfeited}/${sched.igForfeited}`
      : ''
  // IG 스토리 — 피드 상한과 별개로 센다(stories.ts). 계획이 없으면(꺼짐) 생략.
  const st = social?.stories
  const storyNote =
    st && st.enabled && st.planned > 0
      ? ` · 스토리 ${st.published}/${st.planned}${st.failed > 0 ? ` (실패 ${st.failed}${st.lastErrorCode ? `, ${st.lastErrorCode}` : ''})` : ''}`
      : ''
  const publishDetail =
    platforms.length === 0
      ? 'THREADS_*/IG_* 키 미설정 — 복사→수동 게시만'
      : autoPublish.length === 0
        ? `SOCIAL_AUTO_PUBLISH 미설정 — 어드민 수동 발행만 (${platforms.join(', ')})`
        : sched
          ? `오늘 Threads ${sched.threadsPublished}/${sched.threadsLimit} · IG ${sched.igPublished}/${sched.igLimit} (지금까지 목표 ${sched.threadsDue}/${sched.igDue})${forfeitNote}${storyNote}`
          : `자동 발행: ${platforms.join(', ')}`
  // 일시정지 — 정지 상태를 읽지 못하면 크론이 게시를 멈추므로(fail-closed) off 로 보인다.
  const pauseView = social?.pause
  const publishPause: [Health, string] | null = !pauseView
    ? null
    : !pauseView.readable
      ? ['off', '정지 상태를 읽지 못함 — 자동 게시 멈춤']
      : (() => {
          const t = pauseView.effective.threads
          const i = pauseView.effective.instagram
          if (t?.paused && i?.paused) {
            const until = t.until ?? i.until
            return ['off', `일시정지 중 ${until ? `~${etText(until)}` : '(재개할 때까지)'}`]
          }
          if (t?.paused || i?.paused) {
            const which = t?.paused ? 'Threads' : 'IG'
            const until = (t?.paused ? t.until : i?.until) ?? null
            return ['partial', `${which} 일시정지 중 ${until ? `~${etText(until)}` : ''}`.trim()]
          }
          return null
        })()

  const replies = social?.replies
  const [replyH, replyD]: [Health, string] = !cronSecret
    ? ['off', noCron]
    : !replies
      ? ['off', unavailable]
      : !replies.enabled
        ? ['off', 'SOCIAL_AUTO_REPLY 미설정 — 답글 꺼짐']
        : platforms.length === 0
          ? ['off', 'THREADS_*/IG_* 키 미설정 — 답글 불가']
          : replies.dailyLimit === 0
            ? ['partial', `일 상한 0 (예산 ${mode}) — 오늘 답글 없음`]
            : [
                mode === 'full' ? 'on' : 'partial',
                `오늘 답글 ${replies.replied}/${replies.dailyLimit} · 플래그 ${replies.flaggedSensitive} · 스킵 ${replies.skipped}`,
              ]

  const vis = social?.visuals
  const [visH, visD]: [Health, string] = !cronSecret
    ? ['off', noCron]
    : !vis
      ? ['off', unavailable]
      : vis.carouselsPerDay + vis.kineticReelsPerDay === 0
        ? [
            'off',
            `SOCIAL_IG_CAROUSELS/SOCIAL_KINETIC_REELS off · 오늘 켄번즈 릴스 ${vis.kenBurnsReelsToday}`,
          ]
        : [
            mode === 'full' ? 'on' : 'partial',
            `오늘 캐러셀 ${vis.carouselsToday}/${vis.carouselsPerDay} · 키네틱 릴스 ${vis.kineticReelsToday}/${vis.kineticReelsPerDay} · 켄번즈 ${vis.kenBurnsReelsToday}${
              mode === 'full' ? '' : ` (예산 ${mode} — Claude 비주얼 없음)`
            }`,
          ]

  const pb = social?.playbook
  const ageDays =
    pb?.generatedAt && Number.isFinite(Date.parse(pb.generatedAt))
      ? Math.floor((Date.now() - Date.parse(pb.generatedAt)) / 86_400_000)
      : null
  const [learnH, learnD]: [Health, string] = !cronSecret
    ? ['off', noCron]
    : !pb
      ? ['off', unavailable]
      : !pb.enabled
        ? ['off', 'SOCIAL_LEARNING=off — 주간 학습·플레이북 주입 없음']
        : ageDays === null
          ? ['partial', '플레이북 없음 — 지표 붙은 발행 게시물 10건 이상부터 생성']
          : [
              ageDays > 8 ? 'partial' : 'on',
              `플레이북 ${pb.bullets}줄 · ${ageDays}일 전 생성 (게시물 ${pb.basedOnPosts}건 기준)`,
            ]

  return [
    budgetRow,
    {
      id: 'social-drafts',
      label: '소셜 초안 생성',
      kind: 'cron',
      schedule: '매일 08:35·09:05·09:35 UTC (≈ 새벽 3:35–5:35 ET)',
      health: draftH,
      detail: draftD,
    },
    {
      id: 'social-publish',
      label: '소셜 자동 발행',
      kind: publishOn ? 'cron' : 'manual',
      schedule: publishOn ? '하루 9회 (≈ 7am–11pm ET)' : undefined,
      health:
        !cronSecret && publishOn
          ? 'off'
          : publishOn
            ? (publishPause?.[0] ?? 'on')
            : platforms.length > 0
              ? 'partial'
              : 'off',
      detail:
        !cronSecret && publishOn
          ? noCron
          : publishOn && publishPause
            ? `${publishPause[1]} · ${publishDetail}`
            : publishDetail,
    },
    {
      id: 'social-replies',
      label: '소셜 댓글 자동 답글',
      kind: 'cron',
      schedule: '8×/day (≈ every 2h, 8:40am–10:40pm ET)',
      health: replyH,
      detail: replyD,
    },
    {
      id: 'social-visuals',
      label: '소셜 비주얼 (캐러셀·릴스)',
      kind: 'cron',
      schedule: '초안 크론 직후',
      health: visH,
      detail: visD,
    },
    {
      id: 'social-learning',
      label: '소셜 주간 학습',
      kind: 'cron',
      schedule: '매주 월 10:20 UTC (≈ 새벽 5–6시 ET)',
      health: learnH,
      detail: learnD,
    },
  ]
}

/** 지난 돈 점검이 찾은 것과 읽지 못한 것. 읽지 못한 것이 있으면 "문제 없음"이 아니다. */
function lastLookText(look: Awaited<ReturnType<typeof readLastLook>>): string {
  if (look === 'none') return '돈은 아직 한 번도 살펴보지 않았어요.'
  if (look === 'unread') return '돈을 마지막으로 살펴본 기록은 읽지 못했어요.'
  const names = (list: string[]) => list.join(', ')
  return [
    `마지막으로 살펴본 때: ${formatKstDateTime(look.at)}.`,
    look.kinds.length > 0
      ? `찾은 것: ${names(look.kinds.map((kind) => MONEY_KINDS[kind]?.name ?? kind))}.`
      : '찾은 문제는 없어요.',
    ...(look.unread.length > 0
      ? [`읽지 못한 것: ${names(look.unread.map((part) => MONEY_PARTS[part] ?? part))}.`]
      : []),
  ].join(' ')
}

export const GET = withApiMiddleware(
  async (_req: NextRequest, _context: ApiContext) => {
    const cronSecret = Boolean(process.env.CRON_SECRET)
    const vapid = getWebPush() !== null
    const claude = isClaudeAvailable()
    const platforms = configuredPlatforms() // [] | ['threads'] | ['instagram', ...]
    const githubAutofix = isGithubAutofixConfigured()
    const sentry = sentryClientSecret() !== null
    const autoPublish = autoPublishLocales()

    // 소셜 상태 스냅샷(예산·답글·비주얼·학습) — 실패해도 표 전체는 돌려준다.
    let social: SocialStatus | null = null
    try {
      social = await buildSocialStatus()
    } catch (error) {
      logger.warn('[admin/automation-status] social status unavailable', {
        error: error instanceof Error ? error.message : 'unknown',
      })
    }

    // 푸시 구독 수 — 0이면 보낼 대상이 없어 사실상 꺼진 것.
    const activeSubs = await prisma.pushSubscription.count({ where: { failCount: { lt: 5 } } })

    const { mode: salesMode } = await readSales()
    // null: 읽지 못했다 — 기기가 없다고 말하지 않는다.
    const adminDevices = await countAdminDevices().catch(() => null)
    const lastLook = await readLastLook()

    const pushHealth = (): [Health, string] => {
      if (!cronSecret) return ['off', 'CRON_SECRET 미설정 — 크론 거부']
      if (!vapid) return ['off', 'VAPID 키 미설정 — 발송 불가']
      if (activeSubs === 0) return ['partial', '설정 OK이나 활성 구독 0 — 보낼 대상 없음']
      return ['on', `발송 가능 · 활성 구독 ${activeSubs}개`]
    }

    // 점검은 기기가 없어도 하고, 찾은 일은 감사로그에 남는다.
    const watchHealth = (): [Health, string] => {
      if (!cronSecret) return ['off', '서버 설정이 빠져서 점검이 돌지 않아요.']
      if (!vapid) return ['partial', '폰 알림이 아직 설정되지 않아 감사로그에만 남아요.']
      if (adminDevices === null) return ['partial', '알림을 켠 기기 수를 읽지 못했어요.']
      if (adminDevices === 0) {
        return [
          'partial',
          '알림을 켠 관리자 기기가 없어 감사로그에만 남아요. ‘푸시 진단’ 화면에서 켜 주세요.',
        ]
      }
      if (moneyAlertsOff()) return ['partial', '돈 알림은 꺼 두었어요.']
      const on = `문제를 찾으면 관리자 기기 ${adminDevices}대로 알려요.`
      return [typeof lastLook === 'object' && lastLook.unread.length > 0 ? 'partial' : 'on', on]
    }

    const [watchH, watchD] = watchHealth()
    const [pushH, pushD] = pushHealth()
    const [keydayH, keydayD] = pushHealth()
    const [winbackH, winbackD] = pushHealth()

    const automations: AutomationStatus[] = [
      {
        id: 'daily-fortune',
        label: '데일리 운세 푸시',
        kind: 'cron',
        schedule: '매일 22:00 KST',
        health: pushH,
        detail: pushD,
      },
      {
        id: 'keyday-push',
        label: '오늘의 큰 날 푸시',
        kind: 'cron',
        schedule: '매일 22:10 KST',
        health: keydayH,
        detail: keydayD,
      },
      {
        id: 'winback-push',
        label: '휴면 윈백 푸시',
        kind: 'cron',
        schedule: '매일 02:00 KST',
        health: winbackH,
        detail: winbackD,
      },
      ...socialRows(social, { cronSecret, claude, platforms, autoPublish }),
      {
        id: 'anomaly-check',
        label: '돈·크레딧 점검',
        kind: 'cron',
        schedule: '매일 15:00 KST',
        health: watchH,
        detail: cronSecret ? `${watchD} ${lastLookText(lastLook)}` : watchD,
      },
      {
        id: 'sales-ai',
        label: '매출 AI',
        kind: 'cron',
        schedule: '매일 15:10 KST',
        health: !cronSecret || salesMode !== 'on' ? 'off' : claude ? 'on' : 'partial',
        detail: !cronSecret
          ? 'CRON_SECRET 미설정 — 크론 거부'
          : salesMode !== 'on'
            ? SALES_RESTS[salesMode]
            : claude
              ? '매일 세고, 월요일과 안 팔린 7일째에 분석'
              : 'Claude(ANTHROPIC) 키 미설정 — 분석 불가',
      },
      {
        id: 'error-autofix',
        label: '에러 → GitHub 이슈',
        kind: 'webhook',
        health: sentry && githubAutofix ? 'on' : sentry || githubAutofix ? 'partial' : 'off',
        detail:
          sentry && githubAutofix
            ? 'Sentry 웹훅 → 이슈 자동 생성'
            : !sentry && !githubAutofix
              ? 'SENTRY_CLIENT_SECRET + AUTOFIX_GITHUB_* 미설정'
              : !sentry
                ? 'SENTRY_CLIENT_SECRET 미설정'
                : 'AUTOFIX_GITHUB_* 미설정',
      },
      {
        id: 'reset-credits',
        label: '크레딧 리셋·만료',
        kind: 'cron',
        schedule: '매일 00:00 KST',
        health: cronSecret ? 'on' : 'off',
        detail: cronSecret ? '무료 리셋 + 보너스 만료 처리' : 'CRON_SECRET 미설정 — 크론 거부',
      },
      {
        id: 'reconcile',
        label: '결제·활동 재정합',
        kind: 'cron',
        schedule: '매일 02:00 KST',
        health: cronSecret ? 'on' : 'off',
        detail: cronSecret ? 'Stripe·크레딧 정합성 점검' : 'CRON_SECRET 미설정 — 크론 거부',
      },
    ]

    return apiSuccess({
      gates: {
        cronSecret,
        vapid,
        claude,
        socialPlatforms: platforms,
        githubAutofix,
        sentry,
        activeSubscriptions: activeSubs,
      },
      automations,
    })
  },
  createAdminGuard({ route: 'admin/automation-status' })
)
