'use client'

// 소셜 콘텐츠 콘솔 — 상단 성과 대시보드(발행 수·조회수·베스트 글) + 자동화 상태
// 패널(Claude 예산·발행 진행·댓글 답글·플래그 댓글·비주얼·플레이북) + 카테고리
// 탭 + 날짜별 초안 검토/편집/발행. 날짜는 소셜 하루(미국 동부, dayKey.ts) 기준.
// 발행된 Threads·IG 게시물은 insights API 로 조회수·좋아요를 수집해 카드에 표시한다.
// 그 아래 주간 브리핑 카드·최근 7일 게시물 지표 표·쓰레드 계정 표(InsightsPanels.tsx),
// 틱톡·쇼츠 수동 업로드용 숏폼 영상 키트(ShortVideoKitPanel.tsx).
//
// 이 화면은 바깥에 글을 올린다. 그래서 불러오기·저장·승인·반려·게시가 안 되면 반드시 그렇게
// 말하고, 올라갔는지 모르는 글에는 "다시 눌러 주세요"라고 하지 않는다(두 번 올라간다).

import Link from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'
import {
  CATEGORY_META,
  SOCIAL_CATEGORIES,
  SOCIAL_PLATFORMS,
  draftAngle,
  draftCategory,
  type SocialCategory,
  type SocialFormat,
  type SocialPostDraft,
  type SocialVariant,
  type SocialPlatform,
  type SocialDraftStatus,
} from '@/lib/social/types'
import { socialDayKey } from '@/lib/social/dayKey'
import type { SocialSummary } from '@/lib/social/insights'
import type { LearningRow } from '@/lib/social/learn'
import type { ThreadsAccountSnapshot } from '@/lib/social/threadsAccount'
import type { WeeklyBrief } from '@/lib/social/weeklyBrief'
import type { SocialStatus } from '@/lib/social/status'
import type { PauseStateView } from '@/lib/social/agent/contract'
import { askAdmin, UNREADABLE_ANSWER, type AdminAnswer } from '../adminErrorMessages'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
import {
  BUDGET_MODE_KO,
  CHECK_FIRST,
  agentBlockReasonKo,
  budgetReasonKo,
  formatKst,
  isConnectionLost,
  maybePosted,
  publishReasonKo,
} from '../agent/labels'
import PauseControls, { PauseChip } from '../agent/components/PauseControls'
import CrisisReplyTemplate from './CrisisReplyTemplate'
import HiddenCommentsPanel from './HiddenCommentsPanel'
import SelfLinkPanel from './SelfLinkPanel'
import ShortVideoKitPanel from './ShortVideoKitPanel'
import type { SelfLinkView } from '@/lib/social/selfLinkReply'
import { PostMetricsTable, ThreadsAccountTable, WeeklyBriefCard } from './InsightsPanels'

interface PublishResult {
  ok: boolean
  platform: SocialPlatform
  url?: string
  error?: string
  skipped?: string
  /** 실패했지만 실제로 올라갔을 수 있다. */
  uncertain?: boolean
}

interface PublishAnswer {
  /** 결과를 적은 초안. null 이면 적지 못한 것 — 글은 올라갔을 수 있다. */
  draft?: SocialPostDraft | null
  results?: PublishResult[]
  /** 일시정지 중이었다는 안내(정지 중이어도 손 게시는 막지 않는다 — 알리기만). */
  pausedWarning?: string | null
}

interface DraftsAnswer {
  drafts: SocialPostDraft[]
  dates?: string[]
  publishConfigured?: SocialPlatform[]
  autoPublish?: string[]
}

interface InsightsAnswer {
  summary: SocialSummary
  selfLink?: SelfLinkView | null
  recentPosts?: LearningRow[]
  threadsAccount?: ThreadsAccountSnapshot[]
  brief?: WeeklyBrief | null
}

interface GenerateAnswer {
  /** 이번에 채운 결과. 다른 실행이 이미 만드는 중이면 null. */
  fill?: { created?: number; missingSlots?: string[]; mode?: string } | null
  skipped?: string
}

type DraftPatch = Partial<Pick<SocialPostDraft, 'variants' | 'status' | 'hook'>>

type TypedText = Partial<Record<SocialPlatform, string>>
type CardAction = 'save' | 'approve' | 'reject' | 'mark' | 'publish'

/**
 * 카드 하나의 지금 상태. 카드가 아니라 화면이 들고 있다 — 날짜나 주제를 바꾸면 카드는
 * 사라지는데, 적던 글과 늦게 온 "올리지 못했어요"까지 같이 사라지면 안 되기 때문이다.
 */
interface CardState {
  /** 적어 두고 아직 저장하지 않은 글. */
  typed?: TypedText
  busy?: CardAction | null
  note?: Note | null
  /** 정지 중에 손으로 올렸다는 안내. */
  warning?: string | null
}

const JSON_HEADERS = { 'Content-Type': 'application/json' }
const NO_DRAFTS: SocialPostDraft[] = []
const NO_STATE: CardState = {}

/** 문장 속에서 부르는 이름. */
const PLACE_KO: Record<SocialPlatform, string> = {
  instagram: '인스타그램',
  threads: '쓰레드',
  youtube: '유튜브',
}

const placeNames = (list: ReadonlyArray<{ platform: SocialPlatform }>): string =>
  list.map((x) => PLACE_KO[x.platform]).join(', ')

/** '2026-12-09' → '12월 9일' */
function dayKo(date: string): string {
  const [, m, d] = date.split('-')
  return `${Number(m)}월 ${Number(d)}일`
}

const PLATFORM_LABEL: Record<SocialPlatform, string> = {
  instagram: 'Instagram',
  threads: 'Threads',
  youtube: 'YouTube Shorts',
}

const STATUS_STYLE: Record<SocialDraftStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-stone-200 text-stone-600',
  published: 'bg-sky-100 text-sky-800',
}
const STATUS_LABEL: Record<SocialDraftStatus, string> = {
  pending: '검토 대기',
  approved: '승인됨',
  rejected: '반려됨',
  published: '발행됨',
}

const FORMAT_LABEL: Record<SocialFormat, string> = {
  classic: '기본',
  question: '질문',
  for_the_friend: '그 친구',
  send_to: '보내기(구)',
  myth_fact: '미신 vs 사실',
  list3: '3가지',
  this_or_that: '양자택일',
  save_for_later: '저장용 체크',
}

const MODE_STYLE: Record<SocialStatus['budget']['mode'], string> = {
  full: 'bg-emerald-100 text-emerald-800',
  lean: 'bg-amber-100 text-amber-800',
  off: 'bg-stone-200 text-stone-600',
}

// 키 → 라벨. 모르는 kind 는 키 그대로 보여 준다(장부에 kind 가 늘어도 화면이 깨지지 않게).
const SPEND_KIND_LABEL: Record<string, string> = {
  draft: '초안',
  judge: '심사',
  safety: '안전 검사',
  visual: '그림',
  reply: '답글',
  learn: '학습',
  agent: 'AI 비서',
}

const GOVERNOR_REASON_LABEL: Record<string, string> = {
  boost: '이번 달에 목표보다 덜 썼어요',
  forced_on: '늘 넉넉하게 만들도록 정해 뒀어요',
  setting_off: '넉넉하게 만들지 않도록 정해 뒀어요',
  mode_lean: '예산을 아끼는 중이에요',
  mode_off: '지금은 AI가 쉬고 있어요',
  over_line: '이번 달에 목표보다 많이 썼어요',
  busy_today: '오늘은 이미 많이 썼어요',
  over_stage2_line: '이번 달에 너무 많이 써서, 글을 두 개씩만 만들어 보고 골라요',
  kind_pace: '초안이나 심사에 이번 달 몫보다 많이 썼어요',
}

const HEADROOM_KIND_LABEL: Record<string, string> = { draft: '초안', judge: '심사', reply: '답글' }

/** 종류별 한도가 얼마 안 남았을 때 — 무엇이 달라지는지까지(spend.ts socialKindHeadroom). */
function headroomText(kind: string, h: string): string {
  const name = HEADROOM_KIND_LABEL[kind] ?? kind
  const changes = kind === 'draft' || kind === 'judge'
  if (h === 'low') {
    return changes
      ? `${name} 한도를 거의 다 써서, 글을 하나만 만들고 심사하지 않아요`
      : `${name} 한도를 거의 다 썼어요`
  }
  return changes
    ? `${name} 한도를 빨리 쓰고 있어서, 글을 두 개씩만 만들어 보고 골라요`
    : `${name} 한도를 빨리 쓰고 있어요`
}

// 플랫폼 보류 사유 코드 (SocialVetoReason) → 라벨.
const VETO_LABEL: Record<string, string> = {
  judge_veto: '심사 0점',
  safety_veto: '안전 검사에 걸림',
  safety_failed: '안전 검사를 못 함',
}

const SERIES_LABEL: Record<string, string> = {
  y2027: '2027 불의 양(염소)해 카운트다운',
  week12: '12띠 다음 주',
}

// IG 스토리 프레임·상태 라벨 — ko/en 짝(어드민은 ko 를 그린다).
const STORY_FRAME_LABEL: Record<string, { ko: string; en: string }> = {
  morning: { ko: '아침 일진', en: 'Morning day pillar' },
  newpost: { ko: '새 피드 글 알림', en: 'New on the feed' },
  tarot: { ko: '저녁 타로', en: 'Evening tarot' },
  countdown: { ko: '입춘 카운트다운', en: 'Ipchun countdown' },
}
const STORY_STATUS_LABEL: Record<string, { ko: string; en: string }> = {
  planned: { ko: '예정', en: 'Planned' },
  published: { ko: '게시됨', en: 'Published' },
  failed: { ko: '실패', en: 'Failed' },
  uncertain: { ko: '올라갔는지 알 수 없음', en: 'Unknown result' },
  skipped: { ko: '건너뜀', en: 'Skipped' },
  missed: { ko: '놓침', en: 'Missed' },
}
const STORY_STATUS_STYLE: Record<string, string> = {
  planned: 'bg-stone-100 text-stone-600',
  published: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-rose-100 text-rose-800',
  uncertain: 'bg-amber-100 text-amber-800',
  skipped: 'bg-stone-100 text-stone-500',
  missed: 'bg-stone-100 text-stone-500',
}
const STORY_COPY = {
  title: { ko: '📸 인스타 스토리', en: '📸 IG Stories' },
  off: { ko: '꺼져 있어요', en: 'Off' },
  notConfigured: {
    ko: '인스타그램이 연결돼 있지 않아서 올리지 않아요',
    en: 'Instagram is not connected, so none go out',
  },
  autoPublishOff: {
    ko: '저절로 올리기가 꺼져 있어서 스토리도 올리지 않아요',
    en: 'Auto-posting is off, so stories do not go out either',
  },
  published: { ko: '게시', en: 'published' },
  failed: { ko: '실패', en: 'failed' },
  unreadable: { ko: '기록을 읽지 못했어요', en: 'Could not read the story records' },
  retrying: { ko: '다시 올릴 거예요', en: 'will retry' },
  notFeed: { ko: '글 수와 따로 세요', en: 'counted apart from posts' },
} as const

/** 스토리가 안 올라간 까닭 — stories.ts·publish/instagram.ts 의 코드. 원래 코드는 data-code 에 남긴다. */
const STORY_REASON_KO: Record<string, string> = {
  copy_blocked: '쓸 수 없는 말이 있었어요',
  no_feed_post: '알릴 새 글이 없었어요',
  no_tarot_draft: '타로 글이 없었어요',
  tarot_card_on_feed: '같은 카드가 이미 올라갔어요',
  outside_countdown: '카운트다운 기간이 아니에요',
  bad_image_url: '그림 주소가 잘못됐어요',
  not_configured: '인스타그램이 연결돼 있지 않아요',
}

function storyReasonKo(code: string): string {
  if (STORY_REASON_KO[code]) return STORY_REASON_KO[code]
  if (/_m190(_|$)/.test(code)) return '연결이 풀렸어요'
  if (/_network$/.test(code)) return '인스타그램과 연결이 끊겼어요'
  if (code.startsWith('container_')) return '인스타그램이 그림을 받지 않았어요'
  if (code.startsWith('publish_')) return '인스타그램이 올리지 못했어요'
  return '까닭을 알 수 없어요'
}

// 댓글을 사람에게 넘긴 까닭 (replies/classify.ts SENSITIVE_CATEGORIES).
const FLAG_LABEL: Record<string, string> = {
  health: '건강',
  legal: '법',
  money: '돈',
  crisis: '위기',
  minor: '미성년',
  politics: '정치',
}

// 에이전트 예산 줄 — status.budget.agent 가 있을 때만(장부에 agent kind 가 생긴 뒤).
interface AgentBudgetLine {
  todayUsd: number
  dailyCapUsd: number
  monthUsd: number
  monthlyCapUsd: number
  allowed: boolean
  reason: string
}

function readAgentBudget(budget: unknown): AgentBudgetLine | null {
  if (!budget || typeof budget !== 'object') return null
  const a = (budget as { agent?: unknown }).agent
  if (!a || typeof a !== 'object') return null
  const o = a as Record<string, unknown>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return {
    todayUsd: num(o.todayUsd),
    dailyCapUsd: num(o.dailyCapUsd),
    monthUsd: num(o.monthUsd),
    monthlyCapUsd: num(o.monthlyCapUsd),
    allowed: o.allowed !== false,
    reason: typeof o.reason === 'string' ? o.reason : 'ok',
  }
}

function capUsd(n: number): string {
  const v = Number.isFinite(n) ? n : 0
  return Number.isInteger(v) ? `$${v}` : `$${v.toFixed(2)}`
}

function usd(n: number): string {
  return `$${(Number.isFinite(n) ? n : 0).toFixed(2)}`
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

type CategoryFilter = SocialCategory | 'all'

/** 단추를 누른 결과로 보여 줄 말. */
interface Note {
  bad: boolean
  text: string
}
const good = (text: string): Note => ({ bad: false, text })
const bad = (text: string): Note => ({ bad: true, text })

function NoteBox({ note }: { note: Note }) {
  return (
    <p
      role={note.bad ? 'alert' : 'status'}
      className={`rounded-xl px-4 py-3 text-base leading-relaxed ${
        note.bad ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'
      }`}
    >
      {note.text}
    </p>
  )
}

function generateNote(answer: AdminAnswer<GenerateAnswer>, day: string): Note {
  if (!answer.ok) {
    return bad(
      answer.unknown
        ? `${day} 글이 만들어졌는지 알 수 없어요. 아래 목록에 없으면 몇 분 뒤 다시 눌러 주세요.`
        : `글을 만들지 못했어요. ${answer.message}`
    )
  }
  if (answer.data.skipped) {
    return good(`지금 다른 곳에서 ${day} 글을 만드는 중이에요. 몇 분 뒤 다시 열어 주세요.`)
  }
  if (!answer.data.fill) return good(`${day} 글을 다시 불러왔어요.`)
  const { created = 0, missingSlots = [], mode } = answer.data.fill
  if (created > 0) {
    const made = `${day} 글 ${created}개를 만들었어요.`
    return good(
      missingSlots.length > 0
        ? `${made} 아직 ${missingSlots.length}개가 비어 있어요. 한 번 더 누르면 마저 만들어 봐요.`
        : made
    )
  }
  if (missingSlots.length === 0) return good(`${day} 글은 이미 다 있어요. 새로 만들지 않았어요.`)
  return bad(
    mode === 'off'
      ? '글을 만들지 못했어요. 지금은 AI가 쉬고 있어요. 아래 AI 예산에서 까닭을 볼 수 있어요.'
      : '글을 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.'
  )
}

function refreshNote(
  answer: AdminAnswer<{ updated?: number; firstError?: string | null }>,
  day: string
): Note {
  if (!answer.ok) return bad(`조회수를 새로 가져오지 못했어요. ${answer.message}`)
  const { updated = 0, firstError } = answer.data
  if (!firstError) {
    return good(
      updated > 0
        ? `${day} 글 ${updated}개의 숫자를 새로 가져왔어요.`
        : `${day}에는 숫자를 가져올 글이 없어요. 글이 올라간 뒤에 눌러 주세요.`
    )
  }
  const why = /permission/i.test(firstError)
    ? '숫자를 볼 권한이 없어요. 쓰레드와 인스타그램을 새로 연결해야 해요.'
    : isConnectionLost(firstError)
      ? '연결이 풀렸어요. 쓰레드와 인스타그램을 새로 연결해야 해요.'
      : '잠시 뒤 다시 눌러 주세요.'
  return bad(
    updated > 0
      ? `${day} 글 ${updated}개만 새로 가져왔고, 나머지는 가져오지 못했어요. ${why}`
      : `조회수를 새로 가져오지 못했어요. ${why}`
  )
}

/** 아직 올라가지 않았고 지금 올릴 수 있는 곳. */
function openPlaces(variants: SocialVariant[], configured: SocialPlatform[]): SocialVariant[] {
  return variants.filter(
    (v) =>
      configured.includes(v.platform) &&
      v.caption.trim() !== '' &&
      !v.publishedUrl &&
      !v.externalId &&
      !v.publishedAt
  )
}

/** '지금 올리기'의 결과. 올라갔는지 모르면 다시 누르라고 하지 않는다. */
function publishNote(answer: AdminAnswer<PublishAnswer>, asked: SocialVariant[]): Note {
  if (!answer.ok) {
    return bad(
      answer.unknown
        ? `올라갔는지 알 수 없어요. ${placeNames(asked)} ${CHECK_FIRST}`
        : `올리지 못했어요. ${answer.message}`
    )
  }
  const results = answer.data.results ?? []
  const posted = results.filter((r) => r.ok)
  const unsure = results.filter(maybePosted)
  // already_published = 재시도 시 성공분 스킵(중복 방지) — 실패가 아니다.
  const failed = results.filter(
    (r) =>
      !r.ok &&
      !unsure.includes(r) &&
      r.skipped !== 'not_configured' &&
      r.skipped !== 'already_published'
  )
  const lines: string[] = []
  if (posted.length > 0) {
    lines.push(`${placeNames(posted)}에 올렸어요.`)
    if (!answer.data.draft) lines.push('이 화면에는 적어 두지 못했어요. 다시 누르지 마세요.')
  }
  if (unsure.length > 0) {
    lines.push(`${placeNames(unsure)}에는 올라갔는지 알 수 없어요. ${CHECK_FIRST}`)
  }
  for (const r of failed) {
    const why = publishReasonKo(r.skipped ?? r.error)
    lines.push(
      `${PLACE_KO[r.platform]}에는 올리지 못했어요. ${why ? `${why}.` : '잠시 뒤 다시 눌러 주세요.'}`
    )
  }
  if (lines.length === 0) {
    return results.some((r) => r.skipped === 'already_published')
      ? good('이미 올라간 글이에요. 다시 올리지 않았어요.')
      : bad('올릴 수 있는 곳이 없어서 올리지 않았어요.')
  }
  return { bad: unsure.length > 0 || failed.length > 0, text: lines.join(' ') }
}

export default function SocialClient() {
  const [date, setDate] = useState(() => socialDayKey())
  const draftsLoad = useAdminLoad<DraftsAnswer>(`/api/admin/social/drafts?date=${date}`, (d) =>
    Array.isArray(d.drafts)
  )
  const insightsLoad = useAdminLoad<InsightsAnswer>(
    '/api/admin/social/insights',
    (d) => !!d.summary
  )
  const statusLoad = useAdminLoad<{ status: SocialStatus }>(
    '/api/admin/social/status',
    (d) => !!d.status
  )

  // 지금 고른 날짜의 글만 보여 준다. null = 아직 모른다(불러오는 중이거나 실패) — "없어요"가 아니다.
  const loaded = draftsLoad.stale ? null : draftsLoad.data
  const drafts = loaded?.drafts ?? NO_DRAFTS
  // 날짜와 상관없는 것 — 한 날짜를 못 불러와도 다른 날짜로 갈 수 있게 남긴다.
  const dates = draftsLoad.last?.dates ?? []
  const publishConfigured = draftsLoad.last?.publishConfigured ?? []
  const autoPublish = draftsLoad.last?.autoPublish ?? []

  const insights = insightsLoad.data
  const summary = insights?.summary ?? null
  const selfLink = insights?.selfLink?.withLink ? insights.selfLink : null
  const recentPosts = Array.isArray(insights?.recentPosts) ? insights.recentPosts : []
  const threadsAccount = Array.isArray(insights?.threadsAccount) ? insights.threadsAccount : []
  const brief = insights?.brief && Array.isArray(insights.brief.linesKo) ? insights.brief : null
  const status = statusLoad.data?.status ?? null

  const [cards, setCards] = useState<Record<string, CardState>>({})
  const setCard = (id: string, change: (card: CardState) => CardState) =>
    setCards((prev) => ({ ...prev, [id]: change(prev[id] ?? {}) }))
  const [pause, setPause] = useState<PauseStateView | null>(null)
  const [category, setCategory] = useState<CategoryFilter>('all')
  // 플랫폼 필터 — 체크된 플랫폼의 캡션만 카드에 표시 (기본: 전부).
  const [platforms, setPlatforms] = useState<SocialPlatform[]>([...SOCIAL_PLATFORMS])
  const togglePlatform = (p: SocialPlatform) =>
    setPlatforms((prev) => {
      const next = prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
      // 전부 끄면 아무것도 안 보여 혼란 — 최소 1개는 유지.
      return next.length === 0 ? prev : next
    })
  const [generating, setGenerating] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [message, setMessage] = useState<Note | null>(null)

  const generate = async (force = false) => {
    if (
      force &&
      !window.confirm(
        '이 날짜의 글 가운데 아직 올리지 않은 것을 버리고 새로 만들까요? 올린 글과 조회수는 그대로 둬요.'
      )
    ) {
      return
    }
    setGenerating(true)
    setMessage(null)
    const answer = await askAdmin<GenerateAnswer>('/api/admin/social/generate', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ date, ...(force ? { force: true } : {}) }),
    })
    setGenerating(false)
    setMessage(generateNote(answer, dayKo(date)))
    draftsLoad.reload()
    statusLoad.reload()
  }

  // 이 날짜의 발행된 게시물 조회수 재수집.
  const refreshInsights = async () => {
    setRefreshing(true)
    setMessage(null)
    const answer = await askAdmin<{ updated?: number; firstError?: string | null }>(
      '/api/admin/social/insights',
      { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ date }) }
    )
    setRefreshing(false)
    setMessage(refreshNote(answer, dayKo(date)))
    if (!answer.ok) return
    draftsLoad.reload()
    insightsLoad.reload()
    statusLoad.reload()
  }

  const replaceDraft = (next: SocialPostDraft) =>
    draftsLoad.update((d) => ({
      ...d,
      drafts: d.drafts.map((x) => (x.id === next.id ? next : x)),
    }))

  /** 글을 저장하거나 상태를 바꾼다. 됐으면 null, 안 됐으면 화면에 보여 줄 까닭. */
  const persist = async (id: string, patch: DraftPatch): Promise<string | null> => {
    const answer = await askAdmin<{ draft?: SocialPostDraft | null }>(
      `/api/admin/social/drafts/${id}`,
      { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify({ date, ...patch }) }
    )
    if (!answer.ok) return answer.message
    if (!answer.data.draft) return UNREADABLE_ANSWER
    replaceDraft(answer.data.draft)
    if (patch.variants) forgetSaved(id, patch.variants)
    return null
  }

  /** 저장된 글만 지운다 — 저장하는 사이에 더 적은 글은 남는다. */
  const forgetSaved = (id: string, saved: SocialVariant[]) =>
    setCard(id, (card) => {
      const typed: TypedText = { ...card.typed }
      for (const v of saved) if (typed[v.platform] === v.caption) delete typed[v.platform]
      return { ...card, typed }
    })

  /** again = 이미 올라갔을 수 있다는 말을 보고도 다시 올리겠다고 한 곳. 서버는 그런 곳만 다시 올린다. */
  const publish = async (
    id: string,
    again: SocialPlatform[]
  ): Promise<AdminAnswer<PublishAnswer>> => {
    const answer = await askAdmin<PublishAnswer>(`/api/admin/social/publish/${id}`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ date, ...(again.length > 0 ? { again } : {}) }),
    })
    if (answer.ok && answer.data.draft) replaceDraft(answer.data.draft)
    // 결과를 모르거나 적지 못했으면, 서버에 남은 기록을 다시 읽는다.
    else if (answer.ok || answer.unknown) draftsLoad.reload()
    return answer
  }

  const visibleDrafts = useMemo(
    () => (category === 'all' ? drafts : drafts.filter((d) => draftCategory(d) === category)),
    [drafts, category]
  )

  // 이 날짜에 카테고리별 초안이 몇 건인지 (탭 뱃지).
  const categoryCounts = useMemo(() => {
    const counts = new Map<SocialCategory, number>()
    for (const d of drafts) {
      const c = draftCategory(d)
      counts.set(c, (counts.get(c) || 0) + 1)
    }
    return counts
  }, [drafts])

  const selfPosting = selfPostingInfo({ date, drafts, autoPublish, publishConfigured, pause })

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-stone-900">소셜 콘텐츠 스튜디오</h1>
          <p className="mt-1 text-base text-stone-500">
            타로·사주·점성·궁합·캘린더·띠운세 글을 매일(미국 동부 날짜) AI가 써 둬요. 여기서 고치고,
            막고, 바로 올리고, 조회수까지 볼 수 있어요.
          </p>
          <p className="mt-1.5">
            <Link
              href="/admin/agent"
              className="inline-block py-2.5 text-base font-medium text-sky-700 underline underline-offset-2"
            >
              소셜 에이전트 열기 →
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void refreshInsights()}
            disabled={refreshing}
            className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            {refreshing ? '수집 중…' : '📊 조회수 새로고침'}
          </button>
          <button
            type="button"
            onClick={() => void generate()}
            disabled={generating}
            className="rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
          >
            {generating ? '생성 중… (최대 4분)' : '이 날짜 초안 생성'}
          </button>
          <button
            type="button"
            onClick={() => void generate(true)}
            disabled={generating}
            title="미발행 초안을 버리고 현재 프롬프트로 새로 생성 (발행분 보존)"
            className="rounded-full border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
          >
            {generating ? '생성 중…' : '🔄 다시 생성 (덮어쓰기)'}
          </button>
        </div>
      </div>

      {/* 위 단추들의 결과 — 누른 자리 바로 아래에. */}
      {message ? (
        <div className="mb-6">
          <NoteBox note={message} />
        </div>
      ) : null}

      {/* ===== 일시정지 (LLM 없이 즉시 — 에이전트 페이지와 같은 컨트롤) ===== */}
      <div className="mb-6">
        <PauseControls onChange={setPause} onAction={statusLoad.reload} />
      </div>

      {insightsLoad.error || statusLoad.error ? (
        <FailedBox
          what={
            insightsLoad.error && statusLoad.error
              ? '성과와 자동화 상태를'
              : insightsLoad.error
                ? '성과를'
                : '자동화 상태를'
          }
          reason={insightsLoad.error ?? statusLoad.error}
          onRetry={() => {
            if (insightsLoad.error) insightsLoad.reload()
            if (statusLoad.error) statusLoad.reload()
          }}
          retrying={insightsLoad.loading || statusLoad.loading}
          hasOlder={
            (!!insightsLoad.error && !!insightsLoad.data) ||
            (!!statusLoad.error && !!statusLoad.data)
          }
        />
      ) : null}
      {(insightsLoad.loading && !insights && !insightsLoad.error) ||
      (statusLoad.loading && !status && !statusLoad.error) ? (
        <div className="mb-6">
          <LoadingBox>성과와 자동화 상태를 불러오는 중…</LoadingBox>
        </div>
      ) : null}

      {/* ===== 성과 대시보드 ===== */}
      {summary ? (
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="발행 게시물" value={formatCount(summary.publishedPosts)} icon="🚀" />
          <StatCard label="총 조회수" value={formatCount(summary.totalViews)} icon="👁️" />
          <StatCard label="좋아요" value={formatCount(summary.totalLikes)} icon="❤️" />
          <StatCard
            label="답글·리포스트"
            value={formatCount(summary.totalReplies + summary.totalReposts)}
            icon="💬"
          />
          {/* IG 전용 — 예전 응답에는 없을 수 있다(?? 0). 도달은 게시물별 도달의 합. */}
          <StatCard
            label="인스타 본 사람(합)"
            value={formatCount(summary.totalReach ?? 0)}
            icon="📡"
          />
          <StatCard label="인스타 저장" value={formatCount(summary.totalSaves ?? 0)} icon="🔖" />
          <StatCard
            label="인스타 링크 누름"
            value={formatCount(summary.totalProfileLinkTaps ?? 0)}
            icon="🔗"
          />
          {Object.keys(summary.byCategory).length > 0 ? (
            <div className="col-span-2 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm md:col-span-4">
              <p className="mb-2 text-base font-semibold text-stone-600">
                📈 주제별 성과 (쓰레드·인스타)
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
                {SOCIAL_CATEGORIES.filter((c) => summary.byCategory[c]).map((c) => {
                  const b = summary.byCategory[c]
                  const avg = b.posts > 0 ? Math.round(b.views / b.posts) : 0
                  return (
                    <div key={c} className="rounded-lg bg-stone-50 px-3 py-2">
                      <p className="text-xs font-semibold text-stone-700">
                        {CATEGORY_META[c].emoji} {CATEGORY_META[c].labelKo}
                        <span className="ml-1 font-normal text-stone-400">{b.posts}건</span>
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-stone-900">
                        👁️ {formatCount(b.views)}
                        <span className="ml-1.5 text-[11px] font-medium text-stone-500">
                          평균 {formatCount(avg)}
                        </span>
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}
          {summary.best ? (
            <div className="col-span-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 md:col-span-4">
              <p className="text-base font-semibold text-amber-800">
                🏆 베스트 게시물 — 조회수 {formatCount(summary.best.views)}
              </p>
              {/* 글이 길어도 '보기'가 잘려 나가지 않게 줄 밖에 둔다. */}
              <div className="mt-0.5 flex items-center gap-2 text-sm text-stone-800">
                <span className="min-w-0 truncate">
                  {CATEGORY_META[summary.best.category as SocialCategory]?.emoji}{' '}
                  {summary.best.hook}
                </span>
                {summary.best.url ? (
                  <a
                    href={summary.best.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="-my-3 inline-flex min-h-[44px] shrink-0 items-center font-medium text-sky-700 underline"
                  >
                    보기 ↗
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {brief ? <WeeklyBriefCard brief={brief} /> : null}
      <PostMetricsTable rows={recentPosts} />
      <ThreadsAccountTable rows={threadsAccount} />

      {status ? <StatusPanel status={status} /> : null}

      {/* ===== 셀프 링크 댓글 2주 테스트 (첫 Threads 글: 링크 단 날 vs 안 단 날) ===== */}
      {selfLink ? <SelfLinkPanel view={selfLink} /> : null}

      {/* ===== 봇이 숨긴 댓글 (사기·사칭 자동 숨김 + 숨김 해제) ===== */}
      <HiddenCommentsPanel />

      {/* ===== 숏폼 영상 키트 (틱톡·유튜브 쇼츠 수동 업로드 — 영상 다운로드 + 캡션 복사) ===== */}
      <ShortVideoKitPanel />

      {/* ===== 날짜 + 카테고리 탭 ===== */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value || socialDayKey())}
          aria-label="날짜"
          className="min-h-[44px] rounded-lg border border-stone-300 bg-white px-3 text-base text-stone-800 [color-scheme:light]"
        />
        {dates.slice(0, 7).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDate(d)}
            className={
              d === date
                ? 'rounded-full bg-stone-900 px-3 py-1 text-xs font-medium text-white'
                : 'rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-600 hover:bg-stone-200'
            }
          >
            {d.slice(5)}
          </button>
        ))}
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <CategoryTab
          active={category === 'all'}
          onClick={() => setCategory('all')}
          label={`전체 ${drafts.length ? `(${drafts.length})` : ''}`}
        />
        {SOCIAL_CATEGORIES.map((c) => {
          const n = categoryCounts.get(c) || 0
          return (
            <CategoryTab
              key={c}
              active={category === c}
              onClick={() => setCategory(c)}
              label={`${CATEGORY_META[c].emoji} ${CATEGORY_META[c].labelKo}${n ? ` (${n})` : ''}`}
              dim={n === 0}
            />
          )
        })}
      </div>

      {/* 플랫폼 필터 — 어느 플랫폼용 캡션을 볼지 체크 (기본 전부) */}
      <div className="mb-5 flex flex-wrap items-center gap-3 text-sm text-stone-700">
        <span className="text-base font-semibold text-stone-600">플랫폼</span>
        {SOCIAL_PLATFORMS.map((p) => (
          <label key={p} className="flex min-h-[44px] cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={platforms.includes(p)}
              onChange={() => togglePlatform(p)}
              className="h-3.5 w-3.5 cursor-pointer accent-stone-900"
            />
            {PLATFORM_LABEL[p]}
          </label>
        ))}
      </div>

      {draftsLoad.error ? (
        <FailedBox
          what={`${dayKo(date)} 글을`}
          reason={draftsLoad.error}
          onRetry={draftsLoad.reload}
          retrying={draftsLoad.loading}
          hasOlder={!!loaded}
        />
      ) : null}
      {!loaded ? (
        draftsLoad.error ? null : (
          <LoadingBox />
        )
      ) : visibleDrafts.length === 0 ? (
        <EmptyBox>
          {drafts.length === 0
            ? `${dayKo(date)}에는 아직 글이 없어요. 위의 ‘이 날짜 초안 생성’을 누르면 만들어요.`
            : '이 주제의 글은 없어요. 위에서 ‘전체’를 누르면 다 보여요.'}
        </EmptyBox>
      ) : (
        <div className="space-y-6">
          <p className="rounded-xl bg-violet-50 px-4 py-3 text-base leading-relaxed text-violet-900">
            {selfPosting.text}
          </p>
          {visibleDrafts.map((draft) => (
            <DraftCard
              key={draft.id}
              draft={draft}
              card={cards[draft.id] ?? NO_STATE}
              onCard={(patch) => setCard(draft.id, (card) => ({ ...card, ...patch }))}
              onPersist={persist}
              onPublish={publish}
              publishConfigured={publishConfigured}
              visiblePlatforms={platforms}
              goesOutAlone={selfPosting.on}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * 이 날짜의 글이 저절로 올라가는지. 자동 발행은 승인을 기다리지 않는다 — 막는 것은 '반려',
 * 손으로 올렸다는 표시, 일시정지다(schedule.ts isEligibleFor). 정지 상태를 모르면 올라간다고
 * 말한다.
 */
function selfPostingInfo(opts: {
  date: string
  drafts: SocialPostDraft[]
  autoPublish: string[]
  publishConfigured: SocialPlatform[]
  pause: PauseStateView | null
}): { on: boolean; text: string } {
  const { date, drafts, autoPublish, publishConfigured, pause } = opts
  if (date < socialDayKey()) {
    return { on: false, text: '지난 날짜의 글은 저절로 올라가지 않아요.' }
  }
  const places = (['threads', 'instagram'] as const).filter((p) => publishConfigured.includes(p))
  if (places.length === 0 || !drafts.some((d) => autoPublish.includes(d.locale))) {
    return { on: false, text: '지금은 글이 저절로 올라가지 않아요. 직접 올려야 해요.' }
  }
  if (pause?.readable && places.every((p) => pause.effective[p]?.paused)) {
    return {
      on: false,
      text: '지금은 정지 중이라 글이 저절로 올라가지 않아요. 재개하면 반려하지 않은 글은 다시 올라가요.',
    }
  }
  return {
    on: true,
    text: '글은 승인하지 않아도 시간이 되면 저절로 올라가요. 올리고 싶지 않은 글은 ‘반려’를 눌러 주세요.',
  }
}

function StatCard({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
      <p className="text-base font-semibold text-stone-600">
        {icon} {label}
      </p>
      <p className="mt-1 text-2xl font-bold text-stone-900">{value}</p>
    </div>
  )
}

function PanelBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
      <p className="mb-2 text-base font-semibold text-stone-600">{title}</p>
      {children}
    </div>
  )
}

// 오늘 IG 스토리 — 계획·게시·실패 수 + 프레임별 상태(실패 코드). 피드 수와 따로 센다.
function StoriesLine({ stories }: { stories: NonNullable<SocialStatus['stories']> }) {
  if (
    !stories.enabled ||
    stories.configured === false ||
    stories.autoPublish === false ||
    stories.planned === 0
  ) {
    const why = !stories.enabled
      ? STORY_COPY.off.ko
      : stories.configured === false
        ? STORY_COPY.notConfigured.ko
        : stories.autoPublish === false
          ? STORY_COPY.autoPublishOff.ko
          : STORY_COPY.off.ko
    return (
      <p className="mt-0.5 text-base text-stone-500" data-testid="status-stories">
        {STORY_COPY.title.ko} · {why}
      </p>
    )
  }
  return (
    <div className="mt-0.5 text-base text-stone-600" data-testid="status-stories">
      <p>
        {STORY_COPY.title.ko} {STORY_COPY.published.ko} <b>{stories.published}</b>/{stories.planned}
        {stories.failed > 0 ? (
          <span className="ml-1 text-rose-700">
            · {STORY_COPY.failed.ko} {stories.failed}
            {stories.lastErrorCode ? ` · ${storyReasonKo(stories.lastErrorCode)}` : ''}
          </span>
        ) : null}
        <span className="ml-1 text-stone-500">({STORY_COPY.notFeed.ko})</span>
        {!stories.readable ? (
          <span className="ml-1 text-amber-700">· {STORY_COPY.unreadable.ko}</span>
        ) : null}
      </p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {stories.frames.map((f) => (
          <span
            key={f.frame}
            data-testid={`story-frame-${f.frame}`}
            data-code={f.code}
            className={`rounded px-1.5 py-0.5 text-base ${STORY_STATUS_STYLE[f.status] ?? ''}`}
          >
            {STORY_FRAME_LABEL[f.frame]?.ko ?? f.frame} ·{' '}
            {STORY_STATUS_LABEL[f.status]?.ko ?? f.status}
            {f.retrying ? ` (${STORY_COPY.retrying.ko})` : ''}
            {f.code ? ` · ${storyReasonKo(f.code)}` : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

// 자동화 상태 패널 — /api/admin/social/status. 숫자는 전부 운영 장부·초안에서 센 값.
function StatusPanel({ status }: { status: SocialStatus }) {
  const b = status.budget
  const pct = b.budgetUsd > 0 ? Math.min(100, (b.spentUsd / b.budgetUsd) * 100) : 0
  const barColor =
    b.mode === 'full' ? 'bg-emerald-500' : b.mode === 'lean' ? 'bg-amber-500' : 'bg-stone-400'
  const agentBudget = readAgentBudget(b)
  const byKind = (b.byKind ?? {}) as Record<string, number | undefined>
  const kindCaps = (b.kindCaps ?? {}) as Record<string, number | undefined>
  const gov = status.governor ?? null
  // 라벨 순서를 먼저, 그다음 라벨에 없는 kind — 장부에 실제로 있는 kind 만.
  const spendKinds = [
    ...Object.keys(SPEND_KIND_LABEL).filter((k) => k in byKind),
    ...Object.keys(byKind).filter((k) => !(k in SPEND_KIND_LABEL)),
  ]
  const s = status.schedule
  const r = status.replies
  const v = status.visuals
  const pb = status.playbook
  return (
    <div className="mb-6 grid gap-3 md:grid-cols-2">
      <PanelBox title={`💰 소셜 AI 예산 · ${b.month}`}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-lg font-bold text-stone-900">
            {usd(b.spentUsd)}
            <span className="ml-1 text-base font-medium text-stone-500">/ ${b.budgetUsd}</span>
          </p>
          <span
            className={`rounded-full px-2.5 py-0.5 text-base font-semibold ${MODE_STYLE[b.mode]}`}
          >
            {BUDGET_MODE_KO[b.mode] ?? b.mode}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
          <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-base text-stone-600">
          오늘(한국 오전 9시부터) {usd(b.todaySpentUsd)} · 하루 몫 {usd(b.paceUsd)}
          {b.reason !== 'ok' ? (
            <span className="ml-1 text-amber-700">· {budgetReasonKo(b.reason)}</span>
          ) : null}
          {b.ledger === 'unavailable' && b.reason !== 'redis_unavailable' ? (
            <span className="ml-1 text-rose-600">· 예산 기록도 읽지 못하고 있어요.</span>
          ) : null}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {spendKinds.map((k) => (
            <span
              key={k}
              data-testid={`spend-kind-${k}`}
              className="rounded bg-stone-100 px-1.5 py-0.5 text-base text-stone-600"
            >
              {SPEND_KIND_LABEL[k] ?? k} {usd(byKind[k] ?? 0)}
              {typeof kindCaps[k] === 'number' ? ` / ${capUsd(kindCaps[k] as number)}` : ''}
            </span>
          ))}
        </div>
        {gov ? (
          <p className="mt-1.5 text-base text-stone-600" data-testid="status-governor">
            ⚡ 글 만들기{' '}
            <b className={gov.boost ? 'text-emerald-700' : 'text-stone-700'}>
              {gov.boost ? '넉넉하게' : gov.stage === 2 ? '아껴서' : '보통'}
            </b>{' '}
            · 목표 {capUsd(gov.targetUsd)}/월 · 오늘 기준선 {usd(gov.lineUsd)}
            <span className="ml-1 text-stone-500">
              ({GOVERNOR_REASON_LABEL[gov.reason] ?? gov.reason})
            </span>
            {gov.kindHeadroom
              ? Object.entries(gov.kindHeadroom)
                  .filter(([, h]) => h !== 'ok')
                  .map(([k, h]) => (
                    <span
                      key={k}
                      data-testid={`governor-headroom-${k}`}
                      className={h === 'low' ? 'ml-1 text-rose-700' : 'ml-1 text-amber-700'}
                    >
                      · {headroomText(k, h)}
                    </span>
                  ))
              : null}
          </p>
        ) : null}
        {agentBudget ? (
          <p className="mt-1.5 text-base text-stone-600">
            🤖 AI 비서 오늘 {usd(agentBudget.todayUsd)} / {capUsd(agentBudget.dailyCapUsd)} · 이번
            달 {usd(agentBudget.monthUsd)} / {capUsd(agentBudget.monthlyCapUsd)}
            {!agentBudget.allowed ? (
              <span className="ml-1 text-amber-700">
                · {agentBlockReasonKo(agentBudget.reason)}
              </span>
            ) : null}
          </p>
        ) : null}
      </PanelBox>

      <PanelBox title={`📅 오늘 발행 · ${status.dayKey} (미국 동부 날짜)`}>
        <p className="text-base text-stone-800">
          Threads <b>{s.threadsPublished}</b>/{s.threadsLimit}
          <span className="ml-1 text-base text-stone-500">
            (지금까지 목표 {s.threadsDue}
            {(s.threadsForfeited ?? 0) > 0 ? ` · 정지로 건너뜀 ${s.threadsForfeited}` : ''})
          </span>
        </p>
        <p className="mt-0.5 text-base text-stone-800">
          Instagram <b>{s.igPublished}</b>/{s.igLimit}
          <span className="ml-1 text-base text-stone-500">
            (지금까지 목표 {s.igDue}
            {(s.igForfeited ?? 0) > 0 ? ` · 정지로 건너뜀 ${s.igForfeited}` : ''})
          </span>
        </p>
        {status.pause ? (
          <div className="mt-1 text-base" data-testid="status-pause">
            <PauseChip view={status.pause} />
          </div>
        ) : null}
        <p className="mt-1.5 text-base text-stone-600">
          초안 {status.drafts.total}건 · A {status.drafts.byAngle.A} · B {status.drafts.byAngle.B}
          {status.drafts.template > 0 ? ` · AI 없이 만든 글 ${status.drafts.template}` : ''}
          {(status.drafts.vetoed ?? 0) > 0 ? ` · 한 곳에서 보류 ${status.drafts.vetoed}` : ''}
          {status.drafts.byPlatform
            ? ` · 나갈 초안 쓰레드 ${status.drafts.byPlatform.threads} · 인스타 ${status.drafts.byPlatform.instagram}`
            : ''}
          {status.seriesToday
            ? ` · 시리즈: ${SERIES_LABEL[status.seriesToday] ?? status.seriesToday}`
            : ''}
        </p>
        {status.drafts.starved?.length ? (
          <p className="mt-0.5 text-base font-semibold text-red-700" data-testid="status-starved">
            ⚠️ 오늘{' '}
            {status.drafts.starved.map((p) => (p === 'ig' ? '인스타그램' : '쓰레드')).join(', ')}에
            올릴 글이 없어요. 만든 글이 심사나 안전 검사를 통과하지 못했어요. ‘이 날짜 초안 생성’을
            다시 누르거나 글을 직접 고쳐 주세요.
          </p>
        ) : null}
        <p className="mt-0.5 text-base text-stone-600">
          🎞️ 여러 장 글 {v.carouselsToday}/{v.carouselsPerDay} · 글자 영상 {v.kineticReelsToday}/
          {v.kineticReelsPerDay} · 사진 영상 {v.kenBurnsReelsToday}
        </p>
        {status.stories ? <StoriesLine stories={status.stories} /> : null}
      </PanelBox>

      <PanelBox title="💬 댓글 자동 답글 (오늘)">
        {r.enabled ? (
          <p className="text-base text-stone-800">
            답글 <b>{r.replied}</b>/{r.dailyLimit} · 건너뜀 {r.skipped} · 직접 볼 댓글{' '}
            {r.flaggedSensitive}
            <span className="ml-1 text-stone-500">· AI가 살펴본 횟수 {r.llmCalls}</span>
          </p>
        ) : (
          <p className="text-base text-stone-500">꺼져 있어요. 댓글에 저절로 답하지 않아요.</p>
        )}
        {status.flagged.length > 0 ? (
          <ul className="mt-2 max-h-80 space-y-1.5 overflow-y-auto">
            {status.flagged.map((f) => (
              <li
                key={`${f.platform}:${f.commentId}`}
                className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-base"
              >
                <span className="mr-1.5 rounded bg-rose-200 px-1.5 py-0.5 font-semibold text-rose-800">
                  {FLAG_LABEL[f.category] ?? '확인 필요'}
                </span>
                <span className="text-stone-500">
                  {PLACE_KO[f.platform as SocialPlatform] ?? f.platform} · {formatKst(f.at)}
                </span>
                <p className="mt-0.5 text-stone-700">{f.excerpt}</p>
                {f.category === 'crisis' ? (
                  // 위기 댓글 — 봇은 답하지 않는다. 사람이 올릴 988 안내 문구 + 댓글 열기.
                  <CrisisReplyTemplate permalink={f.permalink} />
                ) : f.permalink ? (
                  <a
                    href={f.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block py-2.5 font-medium text-sky-700 underline"
                  >
                    댓글 보기 ↗
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-base text-stone-600">직접 봐야 할 댓글은 없어요.</p>
        )}
      </PanelBox>

      <PanelBox title="🧠 지난 글에서 배운 점">
        {!pb.enabled ? (
          <p className="text-base text-stone-600">
            꺼져 있어요. 잘된 글과 아쉬운 글에서 배우지 않아요.
          </p>
        ) : pb.bullets === 0 ? (
          <p className="text-base text-stone-600">
            아직 없어요. 조회수가 들어온 글이 10개가 되면 월요일마다 만들어요.
          </p>
        ) : (
          <>
            <p className="text-base text-stone-500">
              {pb.generatedAt ? `${dayKo(pb.generatedAt.slice(0, 10))}에 ` : ''}글 {pb.basedOnPosts}
              개를 보고 만들었어요.
            </p>
            <ul className="mt-1.5 space-y-1">
              {pb.items.map((item, i) => (
                <li key={i} className="text-base text-stone-700">
                  <span
                    className={`mr-1.5 rounded px-1.5 py-0.5 font-semibold ${
                      item.kind === 'do'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {item.kind === 'do' ? '하기' : '피하기'}
                  </span>
                  {item.text}
                </li>
              ))}
            </ul>
          </>
        )}
      </PanelBox>
    </div>
  )
}

function CategoryTab({
  active,
  onClick,
  label,
  dim,
}: {
  active: boolean
  onClick: () => void
  label: string
  dim?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? 'rounded-full bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white'
          : `rounded-full bg-stone-100 px-3.5 py-1.5 text-xs font-medium hover:bg-stone-200 ${
              dim ? 'text-stone-400' : 'text-stone-700'
            }`
      }
    >
      {label}
    </button>
  )
}

function MetricsChips({ metrics }: { metrics: NonNullable<SocialVariant['metrics']> }) {
  const chips: Array<[string, number]> = [
    ['👁️', metrics.views],
    ['❤️', metrics.likes],
    ['💬', metrics.replies],
    ['🔁', metrics.reposts + metrics.quotes],
  ]
  return (
    <span className="ml-2 inline-flex items-center gap-2 rounded-full bg-stone-900 px-2.5 py-0.5 text-[11px] font-medium text-white">
      {chips.map(([icon, n]) => (
        <span key={icon}>
          {icon} {formatCount(n)}
        </span>
      ))}
    </span>
  )
}

// 초안 메타 칩 — 각도(A/B)·포맷·심사 점수·카피 출처·릴스 종류.
function DraftChips({ draft }: { draft: SocialPostDraft }) {
  const angle = draftAngle(draft)
  const format = draft.format ?? 'classic'
  const chip = 'rounded px-1.5 py-0.5 text-base font-medium'
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      <span className={`${chip} bg-indigo-100 text-indigo-800`}>
        {angle} · {FORMAT_LABEL[format] ?? format}
      </span>
      {draft.judge ? (
        <span
          className={`${chip} bg-stone-100 text-stone-600`}
          title={draft.judge.rationale || `후보 ${draft.judge.candidates}개 심사`}
        >
          심사 인스타 {draft.judge.instagram} · 쓰레드 {draft.judge.threads}
          {draft.judge.candidates > 1 ? ` (후보 ${draft.judge.candidates})` : ''}
        </span>
      ) : null}
      {draft.copySource === 'template' ? (
        <span className={`${chip} bg-amber-100 text-amber-800`}>AI 없이 만든 글</span>
      ) : null}
      {(['instagram', 'threads'] as const).map((p) =>
        draft.vetoed?.[p] ? (
          <span
            key={`veto-${p}`}
            className={`${chip} bg-rose-100 text-rose-800`}
            title={`${PLACE_KO[p]}에는 이 글을 올리지 않아요.`}
          >
            {p === 'instagram' ? '인스타' : '쓰레드'} 보류 ·{' '}
            {VETO_LABEL[draft.vetoed[p]!] ?? '까닭을 알 수 없어요'}
          </span>
        ) : null
      )}
      {draft.videoKind ? (
        <span className={`${chip} bg-violet-100 text-violet-700`}>
          {draft.videoKind === 'kinetic' ? '글자 영상' : '사진 영상'}
        </span>
      ) : null}
    </div>
  )
}

function DraftCard({
  draft,
  card,
  onCard,
  onPersist,
  onPublish,
  publishConfigured,
  visiblePlatforms,
  goesOutAlone,
}: {
  draft: SocialPostDraft
  card: CardState
  onCard: (patch: CardState) => void
  /** 됐으면 null, 안 됐으면 화면에 보여 줄 까닭. */
  onPersist: (id: string, patch: DraftPatch) => Promise<string | null>
  onPublish: (id: string, again: SocialPlatform[]) => Promise<AdminAnswer<PublishAnswer>>
  publishConfigured: SocialPlatform[]
  visiblePlatforms: SocialPlatform[]
  /** 이 날짜의 글이 저절로 올라가는가. */
  goesOutAlone: boolean
}) {
  const { typed = {}, busy = null, note = null, warning = null } = card

  const variants = draft.variants.map((v) => ({ ...v, caption: typed[v.platform] ?? v.caption }))
  const dirty = draft.variants.some((v, i) => variants[i].caption !== v.caption)

  const cat = draftCategory(draft)
  const meta = CATEGORY_META[cat]

  const run = async (action: CardAction, work: () => Promise<Note>) => {
    onCard({ busy: action, note: null, warning: null })
    const result = await work()
    onCard({ busy: null, note: result })
  }

  /** 저장하지 않은 글이 있으면 먼저 저장한다. 됐으면 null. */
  const saveTyped = async () => (dirty ? onPersist(draft.id, { variants }) : null)

  const save = () =>
    run('save', async () => {
      const failed = await saveTyped()
      return failed
        ? bad(`저장하지 못했어요. ${failed} 적은 글은 그대로 남아 있어요.`)
        : good('저장했어요.')
    })

  const approve = () =>
    run('approve', async () => {
      const unsaved = await saveTyped()
      if (unsaved) return bad(`고친 글을 저장하지 못해서 승인하지 않았어요. ${unsaved}`)
      const failed = await onPersist(draft.id, { status: 'approved' })
      if (failed) return bad(`승인하지 못했어요. ${failed}`)
      return good(dirty ? '고친 글을 저장하고 승인했어요.' : '승인했어요.')
    })

  const reject = () =>
    run('reject', async () => {
      const failed = await onPersist(draft.id, { status: 'rejected' })
      if (failed) {
        return bad(
          goesOutAlone
            ? `반려하지 못했어요. 이 글은 아직 저절로 올라갈 수 있어요. ${failed}`
            : `반려하지 못했어요. ${failed}`
        )
      }
      return good(
        draft.variants.some((v) => v.publishedUrl || v.externalId)
          ? '반려했어요. 이미 올라간 글은 그대로 있어요.'
          : '반려했어요. 이 글은 저절로 올라가지 않아요.'
      )
    })

  // 아직 아무 데도 안 올라간 글이면 이 표시가 자동 발행도 멈춘다. 한 곳에 이미 올라간 글이면
  // 남은 곳에는 그대로 올라간다(schedule.ts markedByHand).
  const markPosted = () =>
    run('mark', async () => {
      const failed = await onPersist(draft.id, { status: 'published' })
      if (failed) return bad(`표시하지 못했어요. ${failed}`)
      if (!goesOutAlone) return good('올린 글로 표시했어요.')
      if (!draft.variants.some((v) => v.publishedUrl || v.externalId || v.publishedAt)) {
        return good('올린 글로 표시했어요. 이 글은 저절로 올라가지 않아요.')
      }
      const left = openPlaces(draft.variants, publishConfigured)
      return good(
        left.length > 0
          ? `올린 글로 표시했어요. ${placeNames(left)}에는 아직 저절로 올라갈 수 있어요. 막으려면 ‘반려’를 눌러 주세요.`
          : '올린 글로 표시했어요.'
      )
    })

  const postNow = async () => {
    const places = openPlaces(variants, publishConfigured)
    if (places.length === 0) {
      const already = draft.variants.some((v) => v.publishedUrl || v.externalId)
      onCard({
        warning: null,
        note: already
          ? good('이미 올라간 글이에요.')
          : bad('올릴 글이 비어 있어요. 글을 적고 저장해 주세요.'),
      })
      return
    }
    const unsure = places.filter((v) => v.publishUncertain)
    const question = [
      unsure.length > 0
        ? `${placeNames(unsure)}에 이미 올라갔을 수 있는 글이에요. 앱에서 먼저 확인해 주세요. 올라가 있으면 같은 글이 두 번 올라가요.\n\n그래도 지금 바로 올릴까요?`
        : '지금 바로 올릴까요?',
      `${dirty ? '고친 글을 저장하고 ' : ''}${placeNames(places)}에 바로 올려요. 올린 글은 여기서 지울 수 없어요.`,
    ].join('\n\n')
    if (!window.confirm(question)) return
    await run('publish', async () => {
      const unsaved = await saveTyped()
      if (unsaved) return bad(`고친 글을 저장하지 못해서 올리지 않았어요. ${unsaved}`)
      const answer = await onPublish(
        draft.id,
        unsure.map((v) => v.platform)
      )
      // 일시정지는 자동화만 멈춘다 — 손 게시는 나가고, 정지 중이었다는 사실만 알려 준다.
      if (answer.ok && typeof answer.data.pausedWarning === 'string') {
        onCard({ warning: answer.data.pausedWarning })
      }
      return publishNote(answer, places)
    })
  }

  const copy = async (v: SocialVariant) => {
    try {
      await navigator.clipboard.writeText(fullText(v))
      onCard({ note: good(`${PLACE_KO[v.platform]} 글을 복사했어요.`) })
    } catch {
      onCard({ note: bad('복사하지 못했어요. 글을 길게 눌러서 복사해 주세요.') })
    }
  }

  const fullText = (v: SocialVariant) =>
    [
      v.caption,
      v.script ? `\n\n${v.script}` : '',
      v.hashtags.length ? `\n\n${v.hashtags.join(' ')}` : '',
    ]
      .join('')
      .trim()

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {draft.cardImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={draft.cardImage}
              alt={draft.cardName}
              width={44}
              height={70}
              className="shrink-0 rounded-md border border-stone-200"
              style={{
                transform: draft.isReversed ? 'rotate(180deg)' : 'none',
                objectFit: 'cover',
              }}
            />
          ) : (
            <div className="flex h-[70px] w-[44px] shrink-0 items-center justify-center rounded-md border border-stone-200 bg-stone-50 text-2xl">
              {meta.emoji}
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-stone-900">
              <span className="mr-1.5 rounded bg-stone-900 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                {meta.emoji} {meta.labelKo}
              </span>
              {draft.cardName}
              <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-medium text-stone-500">
                {draft.locale.toUpperCase()}
              </span>
            </p>
            {draft.hook ? <p className="mt-0.5 text-sm text-stone-500">{draft.hook}</p> : null}
            <DraftChips draft={draft} />
            {draft.videoUrl ? (
              <a
                href={draft.videoUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-block rounded-lg bg-violet-100 px-3 py-2.5 text-base font-medium text-violet-800 hover:bg-violet-200"
              >
                🎬 릴스 영상 열기 (틱톡·쇼츠에 올릴 때)
              </a>
            ) : null}
          </div>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${STATUS_STYLE[draft.status]}`}
        >
          {STATUS_LABEL[draft.status]}
        </span>
      </div>

      {draft.slideImageUrls && draft.slideImageUrls.length > 0 ? (
        <div className="mb-4">
          <p className="mb-1.5 text-base font-semibold text-stone-600">
            🖼️ 인스타 그림 {draft.slideImageUrls.length}장
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {draft.slideImageUrls.map((url, i) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={draft.slides?.[i]?.heading ?? `slide ${i + 1}`}
                  title={draft.slides?.[i]?.heading}
                  width={72}
                  height={90}
                  loading="lazy"
                  className="rounded-md border border-stone-200 object-cover"
                />
              </a>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-4">
        {variants
          .filter((v) => visiblePlatforms.includes(v.platform))
          .map((v) => (
            <div key={v.platform} className="rounded-xl bg-stone-50 p-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-700">
                  {PLATFORM_LABEL[v.platform]}
                  {v.metrics ? <MetricsChips metrics={v.metrics} /> : null}
                </span>
                <button
                  type="button"
                  onClick={() => void copy(v)}
                  className="shrink-0 rounded-md bg-stone-200 px-2 py-1 text-base font-medium text-stone-700 hover:bg-stone-300"
                >
                  복사
                </button>
              </div>
              <textarea
                aria-label={`${PLACE_KO[v.platform]} 글`}
                value={v.caption}
                onChange={(e) =>
                  onCard({
                    typed: { ...typed, [v.platform]: e.target.value },
                    // "저장했어요."가 새로 고친 글 옆에 남지 않게.
                    note: note?.bad ? note : null,
                  })
                }
                rows={v.platform === 'youtube' ? 3 : 4}
                className="w-full resize-y rounded-lg border border-stone-200 bg-white px-3 py-2 text-base text-stone-800"
              />
              {v.script ? (
                <p className="mt-2 whitespace-pre-wrap rounded-lg bg-white px-3 py-2 text-xs text-stone-600">
                  <span className="font-semibold text-stone-500">대본: </span>
                  {v.script}
                </p>
              ) : null}
              {v.hashtags.length ? (
                <p className="mt-2 text-xs text-sky-700">{v.hashtags.join(' ')}</p>
              ) : null}
              {v.publishedUrl ? (
                <a
                  href={v.publishedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center text-sm font-medium text-emerald-700 underline"
                >
                  ✓ 발행된 게시물 보기
                </a>
              ) : v.publishUncertain ? (
                <p className="mt-2 text-base text-amber-800">
                  올라갔는지 알 수 없어요. {PLACE_KO[v.platform]} 앱에서 확인해 주세요. 저절로 다시
                  올리지는 않아요.
                </p>
              ) : v.publishError ? (
                <p className="mt-2 text-base text-rose-700">
                  지난번에 올리지 못했어요.{' '}
                  {publishReasonKo(v.publishError) ? `${publishReasonKo(v.publishError)}.` : ''}
                </p>
              ) : null}
            </div>
          ))}
      </div>

      {dirty ? (
        <p className="mt-4 text-base text-amber-800">고친 글이 아직 저장되지 않았어요.</p>
      ) : null}
      <div className={`${dirty ? 'mt-2' : 'mt-4'} flex flex-wrap items-center gap-2`}>
        {dirty ? (
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy !== null}
            className="min-h-[44px] rounded-full bg-stone-900 px-4 text-base font-medium text-white hover:bg-stone-700 disabled:opacity-50"
          >
            {busy === 'save' ? '저장 중…' : '편집 저장'}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => void approve()}
          disabled={busy !== null}
          className="min-h-[44px] rounded-full bg-emerald-600 px-4 text-base font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          {busy === 'approve' ? '승인 중…' : '승인'}
        </button>
        <button
          type="button"
          onClick={() => void reject()}
          disabled={busy !== null}
          className="min-h-[44px] rounded-full bg-stone-100 px-4 text-base font-medium text-stone-600 hover:bg-stone-200 disabled:opacity-50"
        >
          {busy === 'reject' ? '반려 중…' : '반려'}
        </button>
        {publishConfigured.length > 0 ? (
          <button
            type="button"
            onClick={() => void postNow()}
            disabled={busy !== null}
            className="min-h-[44px] rounded-full bg-violet-600 px-4 text-base font-medium text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {busy === 'publish' ? '올리는 중…' : '지금 올리기'}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => void markPosted()}
          disabled={busy !== null}
          className="min-h-[44px] rounded-full bg-sky-600 px-4 text-base font-medium text-white hover:bg-sky-500 disabled:opacity-50"
        >
          {busy === 'mark' ? '표시 중…' : '발행 완료 표시'}
        </button>
      </div>
      {note ? (
        <div className="mt-3">
          <NoteBox note={note} />
        </div>
      ) : null}
      {warning ? (
        <p className="mt-2 rounded-xl bg-amber-50 px-4 py-3 text-base text-amber-800">
          ⚠️ {warning}
        </p>
      ) : null}
    </div>
  )
}
