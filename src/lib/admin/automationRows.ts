// src/lib/admin/automationRows.ts
//
// 자동화 상태 화면의 줄 — 하는 일(automationJobs.ts)에 "지금 할 수 있는 상태인지"를 붙인다.
// 순수 함수: 읽기는 라우트(api/admin/automation-status)가 하고, 여기서는 읽은 사실을 쉬운
// 한국어로 옮기기만 한다.
//
//   on      할 준비가 다 되어 있다
//   partial 되기는 하지만 빠진 것이 있다 — 상태를 읽지 못한 때도 여기(모르는 것을 '꺼짐'이라
//           하지 않는다)
//   off     지금은 하지 않는다
//
// 화면에 그대로 나가는 글이다. 설정 이름·영어 코드·오류 원문은 쓰지 않는다(로그에 있다).

import type { SocialStatus } from '@/lib/social/status'
import { AUTOMATION_JOBS, cronTimesKst, type AutomationJobId } from './automationJobs'
import { formatKstMonthDay, formatKstMonthDayTime } from './formatKst'

export type AutomationHealth = 'on' | 'partial' | 'off'

export interface AutomationRow {
  id: AutomationJobId | 'site-error'
  label: string
  /** cron — 정해진 시간에 돈다, webhook — 일이 생길 때 */
  kind: 'cron' | 'webhook'
  schedule: string
  health: AutomationHealth
  detail: string
}

type LivePlatform = 'instagram' | 'threads'

/** 60일짜리 플랫폼 연결을 마지막으로 늘린 때와 끊기는 때 (ISO). */
interface PlatformLink {
  refreshedAt: string
  expiresAt: string
}

/** 라우트가 읽어 온 사실. null 은 "읽지 못했거나 기록이 없다" — 0 이나 꺼짐과 다르다. */
export interface AutomationFacts {
  /** CRON_SECRET 이 있다 — 없으면 정기 작업이 모두 거절된다 */
  cronReady: boolean
  /** 폰 알림을 보내는 열쇠가 있다 */
  pushReady: boolean
  /** 알림을 켠 기기 수(회원 전체) */
  devices: number | null
  /** 알림을 켠 관리자 기기 수 */
  adminDevices: number | null
  /** 키가 있는 플랫폼 */
  platforms: readonly LivePlatform[]
  /** 자동으로 올리기가 켜져 있다 */
  autoPublish: boolean
  /** AI 없이 미리 써 둔 틀로도 글을 만든다 */
  templatePosts: boolean
  /** 답글을 쉬어도 위급한 댓글은 계속 찾는다 */
  crisisScan: boolean
  /** 글의 반응을 읽을 키가 있다 */
  insightsReady: boolean
  social: SocialStatus | null
  /** 오늘(소셜 하루) 글 만들기가 마지막 실행까지 끝났을 시각이다 */
  draftRunsDone: boolean
  links: Record<LivePlatform, PlatformLink | null>
  /** 오류 기록 서비스와 연결됐다 */
  errorsConnected: boolean
  /** 검색 사이트에 알리는 열쇠가 있다 */
  searchPing: boolean
  /** 마지막으로 찾은 때 (ISO) */
  lastFound: { credits: string | null; siteError: string | null }
}

/** 상태와 그 까닭. 덧붙일 말이 없으면 까닭을 비운다. */
type State = readonly [AutomationHealth, string?]

const DAY_MS = 86_400_000
/** 매주 하는 일이 이보다 오래 새로 되지 않았으면 한 번 빠진 것이다. */
const WEEKLY_LATE_MS = 8 * DAY_MS

const UNREAD_TEXT = '지금은 상태를 읽지 못했어요. 잠시 뒤에 다시 열어 주세요.'
const UNREAD: State = ['partial', UNREAD_TEXT]
const NO_CRON: State = ['off', '자동 실행 설정이 빠져 있어서 쉬고 있어요.']

const NAME: Record<LivePlatform, string> = { instagram: '인스타그램', threads: '쓰레드' }
const TOPIC: Record<LivePlatform, string> = { instagram: '인스타그램은', threads: '쓰레드는' }
const NOT_LINKED: Record<LivePlatform, string> = {
  instagram: '인스타그램과 연결되어 있지 않아요.',
  threads: '쓰레드와 연결되어 있지 않아요.',
}

/** 소셜 하루('2026-12-23')는 미국 동부 날짜다 — 한국 날짜와 헷갈리지 않게 적는다. */
function usDay(dayKey: string): string {
  const [, month, day] = dayKey.split('-')
  return `${Number(month)}월 ${Number(day)}일(미국 날짜)`
}

const untilText = (until: string | null): string =>
  until ? `${formatKstMonthDayTime(until)}까지` : '다시 켤 때까지'

// ── 회원에게 보내는 알림 ───────────────────────────────────────────────

function memberAlert(f: AutomationFacts): State {
  if (!f.pushReady) return ['off', '폰 알림 설정이 빠져 있어서 보내지 못해요.']
  if (f.devices === null) return UNREAD
  if (f.devices === 0) return ['partial', '알림을 켠 기기가 아직 없어요.']
  return ['on', `지금 알림을 켠 기기는 ${f.devices}대예요.`]
}

// ── 소셜 ──────────────────────────────────────────────────────────────

/** AI 를 쉬는 까닭 (src/lib/social/spend.ts evaluateMode) — 뒤에 "…쉬어요" 를 잇는다. */
const AI_OFF_WHY: Record<string, string> = {
  kill_switch: '사이트 설정에서 글 쓰는 AI를 꺼 두셔서',
  budget_zero: 'AI 비용 한도가 0달러로 되어 있어서',
  no_api_key: '글 쓰는 AI와 연결되지 않아서',
  redis_unavailable: 'AI 비용을 얼마나 썼는지 확인하지 못해서',
  month_100pct: '이번 달 AI 비용 한도를 다 써서',
  day_3x_pace: '오늘 AI 비용을 평소의 3배 넘게 써서',
}
const aiOffWhy = (reason: string): string => AI_OFF_WHY[reason] ?? '지금은 AI를 쓸 수 없어서'

const AI_SAVING_WHY: Record<string, string> = {
  month_85pct: '이번 달 AI 비용을 한도의 85% 넘게 써서',
  day_2x_pace: '오늘 AI 비용을 평소의 2배 넘게 써서',
}
const aiSavingWhy = (reason: string): string => AI_SAVING_WHY[reason] ?? '지금은 AI 비용이 빠듯해서'

/** 예산을 읽지 못한 스냅샷(status.ts unknownBudget) — 꺼진 것이 아니라 모르는 것이다. */
const budgetUnread = (s: SocialStatus): boolean => s.budget.reason === 'status_unavailable'

function costText({ budget }: SocialStatus): string {
  if (budget.ledger !== 'redis') return ''
  return `이번 달 AI 비용은 $${budget.spentUsd.toFixed(2)}이고 한도는 $${budget.budgetUsd}예요.`
}

const sentences = (...parts: string[]): string => parts.filter(Boolean).join(' ')

function draftState(f: AutomationFacts): State {
  const s = f.social
  if (!s) return UNREAD
  const stop = s.pause.effective.drafts
  if (s.pause.readable && stop.paused) return ['off', `${untilText(stop.until)} 멈춰 두셨어요.`]
  if (budgetUnread(s)) return UNREAD
  const { mode, reason } = s.budget
  if (mode === 'off' && !f.templatePosts) {
    return ['off', sentences(`${aiOffWhy(reason)} 새 글을 만들지 않아요.`, costText(s))]
  }

  const { total } = s.drafts
  const starved = (s.drafts.starved ?? []).map((p) => NAME[p === 'ig' ? 'instagram' : 'threads'])
  const videos = s.visuals.kineticReelsToday + s.visuals.kenBurnsReelsToday
  const today =
    total > 0
      ? `${usDay(s.dayKey)} 글은 ${total}개 있어요. 사진 묶음은 ${s.visuals.carouselsToday}개, 영상은 ${videos}개예요.`
      : f.draftRunsDone
        ? `${usDay(s.dayKey)} 글이 보이지 않아요. 소셜 화면에서 확인해 주세요.`
        : `${usDay(s.dayKey)} 글은 아직 만들기 전이에요.`
  const saving =
    mode === 'off'
      ? `${aiOffWhy(reason)} 미리 써 둔 틀로만 글을 만들어요.`
      : mode === 'lean'
        ? `${aiSavingWhy(reason)} 아끼는 중이에요. 글은 만들고, AI로 만드는 사진 묶음과 영상은 쉬어요.`
        : ''
  const empty = starved.length
    ? `${starved.join(', ')}에 올릴 글은 없어요. 만든 글이 모두 검사에서 걸렸어요.`
    : ''
  const lacking = mode !== 'full' || starved.length > 0 || (total === 0 && f.draftRunsDone)
  return [lacking ? 'partial' : 'on', sentences(saving, today, empty, costText(s))]
}

function publishState(f: AutomationFacts): State {
  if (f.platforms.length === 0) {
    return ['off', '인스타그램이나 쓰레드와 연결되어 있지 않아서 올리지 못해요.']
  }
  if (!f.autoPublish) {
    return ['off', '저절로 올리기가 꺼져 있어요. 소셜 화면에서 직접 올려 주세요.']
  }
  const s = f.social
  if (!s) return UNREAD
  // 정지 상태를 모르면 크론도 올리지 않는다(pause.ts).
  if (!s.pause.readable) {
    return ['off', '멈춰 두셨는지 확인하지 못해서, 안전하게 올리지 않고 있어요.']
  }

  const stopped = f.platforms.filter((p) => s.pause.effective[p].paused)
  const stopText = stopped
    .map((p) => `${TOPIC[p]} ${untilText(s.pause.effective[p].until)}`)
    .join(', ')

  const { schedule, stories } = s
  const counts: Record<LivePlatform, { done: number; limit: number; skipped: number }> = {
    instagram: {
      done: schedule.igPublished,
      limit: schedule.igLimit,
      skipped: schedule.igForfeited,
    },
    threads: {
      done: schedule.threadsPublished,
      limit: schedule.threadsLimit,
      skipped: schedule.threadsForfeited,
    },
  }
  const list = (pick: (p: LivePlatform) => string): string => f.platforms.map(pick).join(', ')
  const today =
    s.drafts.total === 0
      ? `${usDay(s.dayKey)}에 올릴 글이 아직 보이지 않아요.`
      : `${usDay(s.dayKey)}에 ${list((p) => `${NAME[p]} ${counts[p].done}개`)}를 올렸어요. 하루에 ${list((p) => `${TOPIC[p]} ${counts[p].limit}개`)}까지예요.`
  const skipped = f.platforms.filter((p) => counts[p].skipped > 0)
  const skippedText = skipped.length
    ? `멈춰 둔 동안 넘어간 글은 ${skipped.map((p) => `${NAME[p]} ${counts[p].skipped}개`).join(', ')}예요.`
    : ''
  const storyText =
    stories?.enabled && stories.planned > 0
      ? sentences(
          `스토리는 ${stories.planned}장 가운데 ${stories.published}장을 올렸어요.`,
          stories.failed > 0
            ? `${stories.failed}장은 올리지 못했거나 결과를 몰라요. 인스타그램 앱에서 봐 주세요.`
            : ''
        )
      : ''

  const health =
    stopped.length === f.platforms.length ? 'off' : stopped.length > 0 ? 'partial' : 'on'
  return [
    health,
    sentences(stopText && `${stopText} 멈춰 두셨어요.`, today, skippedText, storyText),
  ]
}

function replyState(f: AutomationFacts): State {
  if (f.platforms.length === 0) {
    return ['off', '인스타그램이나 쓰레드와 연결되어 있지 않아서 댓글을 읽지 못해요.']
  }
  const s = f.social
  if (!s) return UNREAD
  // 답글은 쉬어도 위급한 댓글 찾기는 돈다(runReplies.ts runCrisisOnly). 저장소를 읽지 못하면
  // 그것도 돌지 않는다.
  const resting = (why: string): State =>
    f.crisisScan ? ['partial', `${why} 위급해 보이는 댓글을 찾는 일만 해요.`] : ['off', why]
  if (!s.replies.enabled) return resting('지금은 답글 달기가 꺼져 있어요.')
  if (!s.pause.readable) {
    return ['off', '멈춰 두셨는지 확인하지 못해서, 안전하게 답글을 달지 않고 있어요.']
  }
  const stop = s.pause.effective.replies
  if (stop.paused) return resting(`답글은 ${untilText(stop.until)} 멈춰 두셨어요.`)
  if (budgetUnread(s)) return UNREAD
  const { mode, reason } = s.budget
  if (mode === 'off') {
    const why = `${aiOffWhy(reason)} 답글은 쉬고 있어요.`
    return reason === 'redis_unavailable' ? ['off', why] : resting(why)
  }
  const { dailyLimit, replied, flaggedSensitive } = s.replies
  if (dailyLimit === 0) return resting('하루 답글 수가 0개로 되어 있어서 답글은 쉬고 있어요.')
  return [
    mode === 'full' ? 'on' : 'partial',
    sentences(
      mode === 'full' ? '' : `${aiSavingWhy(reason)} 답글 수를 줄였어요.`,
      `${usDay(s.dayKey)}에 답글 ${replied}개를 달았어요. 하루에 ${dailyLimit}개까지예요.`,
      flaggedSensitive > 0 ? `직접 봐 주셔야 할 댓글은 ${flaggedSensitive}개예요.` : ''
    ),
  ]
}

function learnState(f: AutomationFacts, now: Date): State {
  const s = f.social
  if (!s) return UNREAD
  const { enabled, generatedAt, basedOnPosts, bullets } = s.playbook
  if (!enabled) return ['off', '사이트 설정에서 꺼 두셨어요.']
  const at = generatedAt ? Date.parse(generatedAt) : NaN
  const last = Number.isFinite(at)
    ? `${formatKstMonthDay(at)}에 글 ${basedOnPosts}개를 보고 요령 ${bullets}개를 정리했어요.`
    : '정리해 둔 요령이 없어요. 반응이 모인 글이 10개가 되면 시작해요.'
  if (budgetUnread(s)) return UNREAD
  const { mode, reason } = s.budget
  if (mode === 'off') return ['off', `${aiOffWhy(reason)} 쉬고 있어요. ${last}`]
  if (mode === 'lean') return ['partial', `${aiSavingWhy(reason)} 이번에는 쉬어요. ${last}`]
  if (!Number.isFinite(at)) return ['partial', last]
  if (now.getTime() - at > WEEKLY_LATE_MS) {
    return ['partial', `${last} 그 뒤로는 새로 정리하지 못했어요.`]
  }
  return ['on', last]
}

function linkState(platform: LivePlatform, f: AutomationFacts, now: Date): State {
  if (!f.platforms.includes(platform)) return ['off', NOT_LINKED[platform]]
  const link = f.links[platform]
  if (!link) return ['partial', '연결을 늘린 기록이 보이지 않아요. 언제 끊기는지 알 수 없어요.']
  const until = formatKstMonthDay(link.expiresAt)
  const last = formatKstMonthDay(link.refreshedAt)
  if (Date.parse(link.expiresAt) <= now.getTime()) {
    return ['off', `연결이 ${until}에 끊겼어요. 다시 연결해야 해요.`]
  }
  if (now.getTime() - Date.parse(link.refreshedAt) > WEEKLY_LATE_MS) {
    return [
      'partial',
      `${last} 뒤로 늘리지 못했어요. 이대로면 ${until}에 끊겨요. 그 전에 다시 연결해야 해요.`,
    ]
  }
  return ['on', `${last}에 늘렸어요. 지금 연결은 ${until}까지예요.`]
}

// ── 관리자 폰 알림 ─────────────────────────────────────────────────────

/** 받을 기기가 없어도 찾은 때는 여기에 남는다(adminAlert.ts). */
function phoneState(f: AutomationFacts, found: string | null): State {
  const last = found
    ? `${formatKstMonthDayTime(found)}에 마지막으로 찾았어요.`
    : '지금까지 찾은 기록은 보이지 않아요.'
  if (!f.pushReady) {
    return ['partial', sentences('폰 알림 설정이 빠져 있어서 알려 드리지 못해요.', last)]
  }
  if (f.adminDevices === null) return ['partial', sentences(UNREAD_TEXT, last)]
  if (f.adminDevices === 0) {
    return [
      'partial',
      sentences('알림을 켠 관리자 기기가 없어요. 푸시 진단 화면에서 켜 주세요.', last),
    ]
  }
  return ['on', sentences(`관리자 기기 ${f.adminDevices}대로 알려요.`, last)]
}

// ── 줄 만들기 ─────────────────────────────────────────────────────────

/** 정기 작업마다 하나씩 — 목록에 더한 작업을 여기서 빠뜨리면 타입 오류. */
const STATES: Record<AutomationJobId, (f: AutomationFacts, now: Date) => State> = {
  'daily-fortune': memberAlert,
  'keyday-push': memberAlert,
  'winback-push': memberAlert,
  'social-drafts': draftState,
  'social-publish': publishState,
  'social-replies': replyState,
  'social-insights': (f) =>
    f.insightsReady ? ['on'] : ['off', '인스타그램이나 쓰레드와 연결되어 있지 않아서 읽지 못해요.'],
  'social-learn': learnState,
  'threads-token-refresh': (f, now) => linkState('threads', f, now),
  'ig-token-refresh': (f, now) => linkState('instagram', f, now),
  'anomaly-check': (f) => phoneState(f, f.lastFound.credits),
  'reconcile-activity': () => ['on'],
  'year-report-settle': () => ['on'],
  'reset-credits': () => ['on'],
  indexnow: (f) =>
    f.searchPing ? ['on'] : ['off', '검색 사이트에 보낼 열쇠가 아직 없어서 쉬고 있어요.'],
}

/** vercel.json 의 정기 작업 전부 + 새 오류 알림(정해진 시간이 아니라 오류가 날 때). */
export function buildAutomationRows(f: AutomationFacts, now: Date): AutomationRow[] {
  const jobs = AUTOMATION_JOBS.map((job): AutomationRow => {
    const [health, why = ''] = f.cronReady ? STATES[job.id](f, now) : NO_CRON
    return {
      id: job.id,
      label: job.label,
      kind: 'cron',
      schedule: cronTimesKst(job.crons),
      health,
      detail: sentences(job.what, why),
    }
  })
  const [health, why = ''] = f.errorsConnected
    ? phoneState(f, f.lastFound.siteError)
    : (['off', '오류 기록 서비스와 연결되어 있지 않아서 알려 드리지 못해요.'] as const)
  return [
    ...jobs,
    {
      id: 'site-error',
      label: '새 오류 알림',
      kind: 'webhook',
      schedule: '새 오류가 생길 때',
      health,
      detail: sentences(
        '사이트에 새 오류가 생기면 폰으로 알려요. 하루에 한 번만 보내고, 밤에 생긴 것은 아침에 보내요.',
        why
      ),
    },
  ]
}
