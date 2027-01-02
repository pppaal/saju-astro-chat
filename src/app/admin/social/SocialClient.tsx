'use client'

// 소셜 콘텐츠 콘솔 — 상단 성과 대시보드(발행 수·조회수·베스트 글) + 자동화 상태
// 패널(Claude 예산·발행 진행·댓글 답글·플래그 댓글·비주얼·플레이북) + 카테고리
// 탭 + 날짜별 초안 검토/편집/발행. 날짜는 소셜 하루(미국 동부, dayKey.ts) 기준.
// 발행된 Threads·IG 게시물은 insights API 로 조회수·좋아요를 수집해 카드에 표시한다.
// 그 아래 주간 브리핑 카드·최근 7일 게시물 지표 표·쓰레드 계정 표(InsightsPanels.tsx),
// 틱톡·쇼츠 수동 업로드용 숏폼 영상 키트(ShortVideoKitPanel.tsx).
// 자동 만화(SOCIAL_TOONS)는 자기 칸(ToonPanel.tsx)에만 나온다 — 아래 초안 목록에는 넣지 않는다.

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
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
import PauseControls, { PauseChip } from '../agent/components/PauseControls'
import CrisisReplyTemplate from './CrisisReplyTemplate'
import HiddenCommentsPanel from './HiddenCommentsPanel'
import SelfLinkPanel from './SelfLinkPanel'
import ShortVideoKitPanel from './ShortVideoKitPanel'
import ToonPanel from './ToonPanel'
import type { SelfLinkView } from '@/lib/social/selfLinkReply'
import { PostMetricsTable, ThreadsAccountTable, WeeklyBriefCard } from './InsightsPanels'

interface PublishResult {
  ok: boolean
  platform: SocialPlatform
  url?: string
  error?: string
  skipped?: string
}

// 손 게시 결과 + 일시정지 경고(정지 중이어도 막지 않는다 — 알리기만).
interface PublishOutcome {
  results: PublishResult[]
  pausedWarning: string | null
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
  visual: '비주얼',
  look: '그림 보기',
  reply: '답글',
  learn: '학습',
  agent: '에이전트',
}

const GOVERNOR_REASON_LABEL: Record<string, string> = {
  boost: '목표 페이스 아래 — 부스트',
  forced_on: 'SOCIAL_BOOST=on',
  setting_off: 'SOCIAL_BOOST=off',
  mode_lean: 'lean 모드',
  mode_off: 'off 모드',
  over_line: '이번 달 지출이 목표 페이스 위',
  busy_today:
    '오늘 에이전트를 많이 썼거나, 오늘 지출 + 실행 한 번의 예약($6)이 하루 lean 선(2×페이스)에 닿음',
  over_stage2_line: '절약 선 넘음 — 정규 슬롯 후보 2',
  kind_pace: '초안·심사 지출이 종류별 월 상한 페이스 위 — 부스트 쉼, 정규 슬롯 후보 2',
}

const HEADROOM_KIND_LABEL: Record<string, string> = { draft: '초안', judge: '심사', reply: '답글' }

// 플랫폼 보류 사유 코드 (SocialVetoReason) → 라벨.
const VETO_LABEL: Record<string, string> = {
  judge_veto: '심사 0점',
  safety_veto: '안전 검사',
  safety_failed: '안전 검사 실패',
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
  uncertain: { ko: '결과 불명(재시도 안 함)', en: 'Unknown result (no retry)' },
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
  title: { ko: '📸 IG 스토리', en: '📸 IG Stories' },
  off: {
    ko: '꺼짐 — SOCIAL_IG_STORIES=off 또는 하루 0장',
    en: 'Off — SOCIAL_IG_STORIES=off or 0 per day',
  },
  notConfigured: {
    ko: 'IG 키 미설정 — 스토리 없음',
    en: 'Instagram keys not set — no stories',
  },
  autoPublishOff: {
    ko: '꺼짐 — SOCIAL_AUTO_PUBLISH 미설정(발행 크론이 스토리 전에 멈춤)',
    en: 'Off — SOCIAL_AUTO_PUBLISH not set (the publish cron stops before stories)',
  },
  published: { ko: '게시', en: 'published' },
  failed: { ko: '실패', en: 'failed' },
  lastError: { ko: '마지막 오류', en: 'last error' },
  unreadable: { ko: '상태 기록을 읽지 못함', en: 'Could not read the story records' },
  retrying: { ko: '재시도 예정', en: 'will retry' },
  notFeed: { ko: '피드 상한(3)과 별개', en: 'separate from the feed cap (3)' },
} as const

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

export default function SocialClient() {
  const [date, setDate] = useState(() => socialDayKey())
  const [allDrafts, setDrafts] = useState<SocialPostDraft[]>([])
  // Comics, example card and written post have their own place above, not in the old list and its counts.
  const drafts = useMemo(() => allDrafts.filter((d) => !d.toon && !d.extra), [allDrafts])
  const [toonRefresh, setToonRefresh] = useState(0)
  const [dates, setDates] = useState<string[]>([])
  const [publishConfigured, setPublishConfigured] = useState<SocialPlatform[]>([])
  const [autoPublish, setAutoPublish] = useState<string[]>([])
  const [summary, setSummary] = useState<SocialSummary | null>(null)
  const [selfLink, setSelfLink] = useState<SelfLinkView | null>(null)
  const [recentPosts, setRecentPosts] = useState<LearningRow[]>([])
  const [threadsAccount, setThreadsAccount] = useState<ThreadsAccountSnapshot[]>([])
  const [brief, setBrief] = useState<WeeklyBrief | null>(null)
  const [status, setStatus] = useState<SocialStatus | null>(null)
  const [category, setCategory] = useState<CategoryFilter>('all')
  // 플랫폼 필터 — 체크된 플랫폼의 캡션만 카드에 표시 (기본: 전부).
  const [platforms, setPlatforms] = useState<SocialPlatform[]>([...SOCIAL_PLATFORMS])
  const togglePlatform = (p: SocialPlatform) =>
    setPlatforms((prev) => {
      const next = prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
      // 전부 끄면 아무것도 안 보여 혼란 — 최소 1개는 유지.
      return next.length === 0 ? prev : next
    })
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const toonDay =
    allDrafts.some((d) => d.toon || d.extra) || (Boolean(status?.toons) && date === status?.dayKey)

  const load = useCallback(async (d: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/social/drafts?date=${d}`, { cache: 'no-store' })
      const json = (await res.json().catch(() => null)) as {
        data?: {
          drafts?: SocialPostDraft[]
          dates?: string[]
          publishConfigured?: SocialPlatform[]
          autoPublish?: string[]
        }
      } | null
      setDrafts(json?.data?.drafts ?? [])
      setDates(json?.data?.dates ?? [])
      setPublishConfigured(json?.data?.publishConfigured ?? [])
      setAutoPublish(json?.data?.autoPublish ?? [])
    } catch {
      setError('초안을 불러오지 못했어요.')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadSummary = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/social/insights', { cache: 'no-store' })
      const json = (await res.json().catch(() => null)) as {
        data?: {
          summary?: SocialSummary
          selfLink?: SelfLinkView | null
          recentPosts?: LearningRow[]
          threadsAccount?: ThreadsAccountSnapshot[]
          brief?: WeeklyBrief | null
        }
      } | null
      if (json?.data?.summary) setSummary(json.data.summary)
      if (json?.data?.selfLink?.withLink) setSelfLink(json.data.selfLink)
      setRecentPosts(Array.isArray(json?.data?.recentPosts) ? json.data.recentPosts : [])
      setThreadsAccount(Array.isArray(json?.data?.threadsAccount) ? json.data.threadsAccount : [])
      setBrief(json?.data?.brief && Array.isArray(json.data.brief.linesKo) ? json.data.brief : null)
    } catch {
      /* 요약 실패는 치명적이지 않음 — 조용히 스킵 */
    }
  }, [])

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/social/status', { cache: 'no-store' })
      const json = (await res.json().catch(() => null)) as {
        data?: { status?: SocialStatus }
      } | null
      if (json?.data?.status) setStatus(json.data.status)
    } catch {
      /* 상태 패널 실패는 치명적이지 않음 — 조용히 스킵 */
    }
  }, [])

  useEffect(() => {
    void load(date)
  }, [date, load])

  useEffect(() => {
    void loadSummary()
    void loadStatus()
  }, [loadSummary, loadStatus])

  const generate = async (force = false) => {
    if (
      force &&
      !window.confirm(
        toonDay
          ? '뺀 만화와 빈자리를 새 만화로 채워요. 몇 분 걸려요. 계속할까요?'
          : '이 날짜의 미발행 초안을 버리고 새로 생성합니다 (발행된 초안·조회수 기록은 보존). 계속할까요?'
      )
    ) {
      return
    }
    setGenerating(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/social/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, ...(force ? { force: true } : {}) }),
      })
      const json = (await res.json().catch(() => null)) as {
        data?: { drafts?: SocialPostDraft[] }
      } | null
      if (!res.ok) {
        setError('생성에 실패했어요 (Claude 키/네트워크 확인).')
        return
      }
      setDrafts(json?.data?.drafts ?? [])
      await load(date)
      setToonRefresh((n) => n + 1)
      await loadStatus()
    } catch {
      setError('생성 중 오류가 발생했어요.')
    } finally {
      setGenerating(false)
    }
  }

  // 이 날짜의 발행된 Threads 게시물 조회수 재수집.
  const refreshInsights = async () => {
    setRefreshing(true)
    setNotice(null)
    setError(null)
    try {
      const res = await fetch('/api/admin/social/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date }),
      })
      const json = (await res.json().catch(() => null)) as {
        data?: { drafts?: SocialPostDraft[]; updated?: number; firstError?: string | null }
      } | null
      if (!res.ok) {
        setError('조회수 수집 실패 — THREADS_ACCESS_TOKEN 설정을 확인하세요.')
        return
      }
      if (json?.data?.drafts) setDrafts(json.data.drafts)
      const updated = json?.data?.updated ?? 0
      const firstError = json?.data?.firstError
      if (firstError) {
        setError(
          firstError.toLowerCase().includes('permission')
            ? '조회수 수집에 threads_manage_insights 권한이 필요해요 — Meta 앱에서 권한 추가 후 토큰을 재발급하세요.'
            : `일부 수집 실패: ${firstError}`
        )
      }
      setNotice(
        updated > 0 ? `게시물 ${updated}건의 조회수를 갱신했어요.` : '갱신할 발행 게시물이 없어요.'
      )
      await loadSummary()
      await loadStatus()
    } finally {
      setRefreshing(false)
    }
  }

  const persist = useCallback(
    async (id: string, patch: Partial<Pick<SocialPostDraft, 'variants' | 'status' | 'hook'>>) => {
      const res = await fetch(`/api/admin/social/drafts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, ...patch }),
      })
      const json = (await res.json().catch(() => null)) as {
        data?: { draft?: SocialPostDraft }
      } | null
      const updated = json?.data?.draft
      if (res.ok && updated) {
        setDrafts((prev) => prev.map((d) => (d.id === id ? updated : d)))
      }
    },
    [date]
  )

  const publish = useCallback(
    async (id: string): Promise<PublishOutcome> => {
      const res = await fetch(`/api/admin/social/publish/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date }),
      })
      const json = (await res.json().catch(() => null)) as {
        data?: {
          draft?: SocialPostDraft
          results?: PublishResult[]
          pausedWarning?: string | null
        }
      } | null
      const updated = json?.data?.draft
      if (res.ok && updated) {
        setDrafts((prev) => prev.map((d) => (d.id === id ? updated : d)))
      }
      return {
        results: json?.data?.results ?? [],
        pausedWarning:
          typeof json?.data?.pausedWarning === 'string' ? json.data.pausedWarning : null,
      }
    },
    [date]
  )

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

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-stone-900">소셜 콘텐츠 스튜디오</h1>
          <p className="mt-1 text-sm text-stone-500">
            타로·사주·점성·궁합·캘린더·띠운세 초안을 매일(미국 동부 기준) 자동 생성 — 검토 후 원클릭
            발행, 발행 후 조회수까지 한 화면에서.
          </p>
          {autoPublish.length > 0 ? (
            <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
              ⚡ 완전 자동 발행 켜짐 ({autoPublish.join(', ').toUpperCase()}) —{' '}
              {status?.toons
                ? '기다리는 만화는 "올려도 돼요"를 눌러야 올라갑니다'
                : '매일 아침 승인 없이 게시됩니다'}
            </p>
          ) : null}
          <p className="mt-1.5">
            <Link
              href="/admin/agent"
              className="text-sm font-medium text-sky-700 underline underline-offset-2"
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

      {/* ===== 일시정지 (LLM 없이 즉시 — 에이전트 페이지와 같은 컨트롤) ===== */}
      <div className="mb-6">
        <PauseControls onAction={() => void loadStatus()} />
      </div>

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
          <StatCard label="IG 도달(합)" value={formatCount(summary.totalReach ?? 0)} icon="📡" />
          <StatCard label="IG 저장" value={formatCount(summary.totalSaves ?? 0)} icon="🔖" />
          <StatCard
            label="IG 프로필 링크 탭"
            value={formatCount(summary.totalProfileLinkTaps ?? 0)}
            icon="🔗"
          />
          {Object.keys(summary.byCategory).length > 0 ? (
            <div className="col-span-2 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm md:col-span-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                📈 카테고리별 성과 (Threads·IG)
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
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                🏆 베스트 게시물 — 조회수 {formatCount(summary.best.views)}
              </p>
              <p className="mt-0.5 truncate text-sm text-stone-800">
                {CATEGORY_META[summary.best.category as SocialCategory]?.emoji} {summary.best.hook}
                {summary.best.url ? (
                  <a
                    href={summary.best.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-2 text-xs font-medium text-sky-700 underline"
                  >
                    보기 ↗
                  </a>
                ) : null}
              </p>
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
          className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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

      {/* ===== 자동 만화 (SOCIAL_TOONS 가 켜졌거나 그날 만화가 있을 때만) ===== */}
      <ToonPanel
        date={date}
        onDate={setDate}
        refresh={toonRefresh}
        making={generating}
        onMakeNew={() => void generate(true)}
      />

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
        <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
          플랫폼
        </span>
        {SOCIAL_PLATFORMS.map((p) => (
          <label key={p} className="flex cursor-pointer items-center gap-1.5">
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

      {error ? (
        <div className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      ) : null}
      {notice ? (
        <div className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      ) : null}

      {loading ? (
        <div className="py-16 text-center text-sm text-stone-400">불러오는 중…</div>
      ) : visibleDrafts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 py-16 text-center text-sm text-stone-500">
          {drafts.length === 0 && toonDay
            ? '이 날은 만화만 나가요. 위의 만화 칸을 봐 주세요.'
            : drafts.length === 0
              ? '이 날짜의 초안이 없어요. 상단 "이 날짜 초안 생성"을 눌러 초안을 만드세요.'
              : '이 카테고리의 초안이 없어요. (구버전 초안은 타로로 분류됩니다)'}
        </div>
      ) : (
        <div className="space-y-6">
          {visibleDrafts.map((draft) => (
            <DraftCard
              key={draft.id}
              draft={draft}
              onPersist={persist}
              onPublish={publish}
              publishConfigured={publishConfigured}
              visiblePlatforms={platforms}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
        {icon} {label}
      </p>
      <p className="mt-1 text-2xl font-bold text-stone-900">{value}</p>
    </div>
  )
}

function PanelBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
        {title}
      </p>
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
      <p className="mt-0.5 text-xs text-stone-500" data-testid="status-stories">
        {STORY_COPY.title.ko} · {why}
      </p>
    )
  }
  return (
    <div className="mt-0.5 text-xs text-stone-600" data-testid="status-stories">
      <p>
        {STORY_COPY.title.ko} {STORY_COPY.published.ko} <b>{stories.published}</b>/{stories.planned}
        {stories.failed > 0 ? (
          <span className="ml-1 text-rose-700">
            · {STORY_COPY.failed.ko} {stories.failed}
            {stories.lastErrorCode ? ` · ${STORY_COPY.lastError.ko} ${stories.lastErrorCode}` : ''}
          </span>
        ) : null}
        <span className="ml-1 text-stone-400">({STORY_COPY.notFeed.ko})</span>
        {!stories.readable ? (
          <span className="ml-1 text-amber-700">· {STORY_COPY.unreadable.ko}</span>
        ) : null}
      </p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {stories.frames.map((f) => (
          <span
            key={f.frame}
            data-testid={`story-frame-${f.frame}`}
            className={`rounded px-1.5 py-0.5 text-[11px] ${STORY_STATUS_STYLE[f.status] ?? ''}`}
          >
            {STORY_FRAME_LABEL[f.frame]?.ko ?? f.frame} ·{' '}
            {STORY_STATUS_LABEL[f.status]?.ko ?? f.status}
            {f.retrying ? ` (${STORY_COPY.retrying.ko})` : ''}
            {f.code ? ` · ${f.code}` : ''}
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
      <PanelBox title={`💰 소셜 Claude 예산 · ${b.month}`}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-lg font-bold text-stone-900">
            {usd(b.spentUsd)}
            <span className="ml-1 text-sm font-medium text-stone-500">/ ${b.budgetUsd}</span>
          </p>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${MODE_STYLE[b.mode]}`}
          >
            {b.mode}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
          <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-xs text-stone-600">
          오늘(UTC) {usd(b.todaySpentUsd)} · 페이스 {usd(b.paceUsd)}/일
          {b.reason !== 'ok' ? <span className="ml-1 text-amber-700">· {b.reason}</span> : null}
          {b.ledger === 'unavailable' ? (
            <span className="ml-1 text-rose-600">· Redis 장부 불가 — 소셜 Claude 정지</span>
          ) : null}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {spendKinds.map((k) => (
            <span
              key={k}
              data-testid={`spend-kind-${k}`}
              className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600"
            >
              {SPEND_KIND_LABEL[k] ?? k} {usd(byKind[k] ?? 0)}
              {typeof kindCaps[k] === 'number' ? ` / ${capUsd(kindCaps[k] as number)}` : ''}
            </span>
          ))}
        </div>
        {gov ? (
          <p className="mt-1.5 text-xs text-stone-600" data-testid="status-governor">
            ⚡ 조절기{' '}
            <b className={gov.boost ? 'text-emerald-700' : 'text-stone-700'}>
              {gov.boost ? '부스트' : gov.stage === 2 ? '절약' : '보통'}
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
                      · {HEADROOM_KIND_LABEL[k] ?? k}{' '}
                      {h === 'low'
                        ? '상한 거의 다 씀 — 후보 1, 심사 없음'
                        : '상한 페이스 위 — 후보 2'}
                    </span>
                  ))
              : null}
          </p>
        ) : null}
        {agentBudget ? (
          <p className="mt-1.5 text-xs text-stone-600">
            🤖 에이전트 오늘 {usd(agentBudget.todayUsd)} / {capUsd(agentBudget.dailyCapUsd)} · 이번
            달 {usd(agentBudget.monthUsd)} / {capUsd(agentBudget.monthlyCapUsd)}
            {!agentBudget.allowed ? (
              <span className="ml-1 text-amber-700">· 사용 불가 ({agentBudget.reason})</span>
            ) : null}
          </p>
        ) : null}
      </PanelBox>

      <PanelBox title={`📅 오늘 발행 · ${status.dayKey} (ET)`}>
        <p className="text-sm text-stone-800">
          Threads <b>{s.threadsPublished}</b>/{s.threadsLimit}
          <span className="ml-1 text-xs text-stone-500">
            (지금까지 목표 {s.threadsDue}
            {(s.threadsForfeited ?? 0) > 0 ? ` · 정지로 건너뜀 ${s.threadsForfeited}` : ''})
          </span>
        </p>
        <p className="mt-0.5 text-sm text-stone-800">
          Instagram <b>{s.igPublished}</b>/{s.igLimit}
          <span className="ml-1 text-xs text-stone-500">
            (지금까지 목표 {s.igDue}
            {(s.igForfeited ?? 0) > 0 ? ` · 정지로 건너뜀 ${s.igForfeited}` : ''})
          </span>
        </p>
        {status.pause ? (
          <div className="mt-1 text-xs" data-testid="status-pause">
            <PauseChip view={status.pause} />
          </div>
        ) : null}
        <p className="mt-1.5 text-xs text-stone-600">
          초안 {status.drafts.total}건 · A {status.drafts.byAngle.A} · B {status.drafts.byAngle.B}
          {status.drafts.template > 0 ? ` · 템플릿 ${status.drafts.template}` : ''}
          {(status.drafts.vetoed ?? 0) > 0 ? ` · 한 플랫폼 보류 ${status.drafts.vetoed}` : ''}
          {status.drafts.byPlatform
            ? ` · 나갈 초안 Threads ${status.drafts.byPlatform.threads} · IG ${status.drafts.byPlatform.instagram}`
            : ''}
          {status.seriesToday
            ? ` · 시리즈: ${SERIES_LABEL[status.seriesToday] ?? status.seriesToday}`
            : ''}
        </p>
        {status.toons?.waiting?.length ? (
          <p
            className="mt-0.5 text-xs font-semibold text-amber-800"
            data-testid="status-toons-waiting"
          >
            기다리는 만화 {status.toons.waiting.length}편 —{' '}
            {status.toons.waiting
              .map((c) => `${c.on === 'instagram' ? '인스타그램' : '쓰레드'} "${c.title}"`)
              .join(', ')}
            {'. 아래 만화 칸에서 "올려도 돼요"를 눌러야 올라가요.'}
          </p>
        ) : null}
        {status.drafts.starved?.length && status.toons ? (
          <p className="mt-0.5 text-xs font-semibold text-red-700" data-testid="status-starved">
            ⚠️ 오늘 만화가 없는 곳:{' '}
            {status.drafts.starved.map((p) => (p === 'ig' ? 'Instagram' : 'Threads')).join(', ')}
            {'. 만화 칸에서 "빈자리에 새 만화 만들기"를 눌러 주세요.'}
          </p>
        ) : status.drafts.starved?.length ? (
          <p className="mt-0.5 text-xs font-semibold text-red-700" data-testid="status-starved">
            ⚠️ 오늘 나갈 초안이 없는 플랫폼:{' '}
            {status.drafts.starved.map((p) => (p === 'ig' ? 'Instagram' : 'Threads')).join(', ')} —
            초안 크론이 다 돌았는데 보류(심사·안전 검사)로 비었다. 초안 생성을 다시 돌리거나 직접
            수정하세요.
          </p>
        ) : null}
        <p className="mt-0.5 text-xs text-stone-600">
          🎞️ 캐러셀 {v.carouselsToday}/{v.carouselsPerDay} · 키네틱 릴스 {v.kineticReelsToday}/
          {v.kineticReelsPerDay} · 켄번즈 {v.kenBurnsReelsToday}
        </p>
        {status.stories ? <StoriesLine stories={status.stories} /> : null}
      </PanelBox>

      <PanelBox title="💬 댓글 자동 답글 (오늘)">
        {r.enabled ? (
          <p className="text-sm text-stone-800">
            답글 <b>{r.replied}</b>/{r.dailyLimit} · 스킵 {r.skipped} · 플래그 {r.flaggedSensitive}
            <span className="ml-1 text-xs text-stone-500">· Claude 판단 {r.llmCalls}회</span>
          </p>
        ) : (
          <p className="text-sm text-stone-500">
            꺼짐 — SOCIAL_AUTO_REPLY=on 일 때만 답글을 답니다.
          </p>
        )}
        {status.flagged.length > 0 ? (
          <ul className="mt-2 max-h-80 space-y-1.5 overflow-y-auto">
            {status.flagged.map((f) => (
              <li
                key={`${f.platform}:${f.commentId}`}
                className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs"
              >
                <span className="mr-1.5 rounded bg-rose-200 px-1.5 py-0.5 font-semibold text-rose-800">
                  {f.category}
                </span>
                <span className="text-stone-500">
                  {f.platform} · {f.at.slice(0, 16).replace('T', ' ')}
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
                    className="font-medium text-sky-700 underline"
                  >
                    댓글 보기 ↗
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-xs text-stone-400">플래그된 민감 댓글 없음</p>
        )}
      </PanelBox>

      <PanelBox title="🧠 주간 플레이북">
        {!pb.enabled ? (
          <p className="text-sm text-stone-500">꺼짐 — SOCIAL_LEARNING=off</p>
        ) : pb.bullets === 0 ? (
          <p className="text-sm text-stone-500">
            아직 없음 — 지표가 붙은 발행 게시물이 10건 이상이면 매주 월요일 생성돼요.
          </p>
        ) : (
          <>
            <p className="text-xs text-stone-500">
              {pb.generatedAt?.slice(0, 10)} 생성 · 게시물 {pb.basedOnPosts}건 기준
            </p>
            <ul className="mt-1.5 space-y-1">
              {pb.items.map((item, i) => (
                <li key={i} className="text-xs text-stone-700">
                  <span
                    className={`mr-1.5 rounded px-1.5 py-0.5 font-semibold ${
                      item.kind === 'do'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {item.kind === 'do' ? 'DO' : 'AVOID'}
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
  const chip = 'rounded px-1.5 py-0.5 text-[11px] font-medium'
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
          심사 IG {draft.judge.instagram} · Th {draft.judge.threads}
          {draft.judge.candidates > 1 ? ` (후보 ${draft.judge.candidates})` : ''}
        </span>
      ) : null}
      {draft.copySource === 'template' ? (
        <span className={`${chip} bg-amber-100 text-amber-800`}>템플릿 카피</span>
      ) : null}
      {(['instagram', 'threads'] as const).map((p) =>
        draft.vetoed?.[p] ? (
          <span
            key={`veto-${p}`}
            className={`${chip} bg-rose-100 text-rose-800`}
            title="이 플랫폼에는 게시하지 않습니다 (사유 코드만 기록)"
          >
            {p === 'instagram' ? 'IG' : 'Th'} 보류 ·{' '}
            {VETO_LABEL[draft.vetoed[p]!] ?? draft.vetoed[p]}
          </span>
        ) : null
      )}
      {draft.videoKind ? (
        <span className={`${chip} bg-violet-100 text-violet-700`}>
          {draft.videoKind === 'kinetic' ? '키네틱 릴스' : '켄번즈 릴스'}
        </span>
      ) : null}
    </div>
  )
}

function DraftCard({
  draft,
  onPersist,
  onPublish,
  publishConfigured,
  visiblePlatforms,
}: {
  draft: SocialPostDraft
  onPersist: (
    id: string,
    patch: Partial<Pick<SocialPostDraft, 'variants' | 'status' | 'hook'>>
  ) => Promise<void>
  onPublish: (id: string) => Promise<PublishOutcome>
  publishConfigured: SocialPlatform[]
  visiblePlatforms: SocialPlatform[]
}) {
  const [variants, setVariants] = useState<SocialVariant[]>(draft.variants)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [publishMsg, setPublishMsg] = useState<string | null>(null)
  const [pausedWarning, setPausedWarning] = useState<string | null>(null)

  useEffect(() => {
    setVariants(draft.variants)
    setDirty(false)
  }, [draft.variants])

  const cat = draftCategory(draft)
  const meta = CATEGORY_META[cat]

  const editCaption = (platform: SocialPlatform, caption: string) => {
    setVariants((prev) => prev.map((v) => (v.platform === platform ? { ...v, caption } : v)))
    setDirty(true)
  }

  const save = async () => {
    setSaving(true)
    await onPersist(draft.id, { variants })
    setSaving(false)
    setDirty(false)
  }

  const setStatus = (status: SocialDraftStatus) => void onPersist(draft.id, { status })

  const doPublish = async () => {
    setPublishing(true)
    setPublishMsg(null)
    setPausedWarning(null)
    const { results, pausedWarning: warning } = await onPublish(draft.id)
    setPublishing(false)
    // 일시정지는 자동화만 멈춘다 — 손 게시는 나가고, 정지 중이었다는 사실만 알려 준다.
    setPausedWarning(warning)
    const ok = results.filter((r) => r.ok).map((r) => r.platform)
    // already_published = 재시도 시 성공분 스킵(중복 방지) — 실패가 아니다.
    const failed = results.filter(
      (r) => !r.ok && r.skipped !== 'not_configured' && r.skipped !== 'already_published'
    )
    setPublishMsg(
      [
        ok.length ? `발행됨: ${ok.join(', ')}` : '',
        failed.length
          ? `실패: ${failed.map((r) => `${r.platform}(${r.error || r.skipped})`).join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join(' · ') || '발행 가능한 플랫폼이 없어요.'
    )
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
              className="rounded-md border border-stone-200"
              style={{
                transform: draft.isReversed ? 'rotate(180deg)' : 'none',
                objectFit: 'cover',
              }}
            />
          ) : (
            <div className="flex h-[70px] w-[44px] items-center justify-center rounded-md border border-stone-200 bg-stone-50 text-2xl">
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
                className="mt-1 inline-block rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-medium text-violet-700 hover:bg-violet-200"
              >
                🎬 릴스 영상 (IG 자동 · TikTok/Shorts 업로드용)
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
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
            🖼️ IG 캐러셀 {draft.slideImageUrls.length}장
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
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-bold text-stone-700">
                  {PLATFORM_LABEL[v.platform]}
                  {v.metrics ? <MetricsChips metrics={v.metrics} /> : null}
                </span>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(fullText(v))}
                  className="rounded-md bg-stone-200 px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-300"
                >
                  복사
                </button>
              </div>
              <textarea
                value={v.caption}
                onChange={(e) => editCaption(v.platform, e.target.value)}
                rows={v.platform === 'youtube' ? 3 : 4}
                className="w-full resize-y rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800"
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
                  className="mt-2 inline-block text-xs font-medium text-emerald-700 underline"
                >
                  ✓ 발행된 게시물 보기
                </a>
              ) : v.publishError ? (
                <p className="mt-2 text-xs text-rose-600">발행 실패: {v.publishError}</p>
              ) : null}
            </div>
          ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {dirty ? (
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="rounded-full bg-stone-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
          >
            {saving ? '저장 중…' : '편집 저장'}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setStatus('approved')}
          className="rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-500"
        >
          승인
        </button>
        <button
          type="button"
          onClick={() => setStatus('rejected')}
          className="rounded-full bg-stone-100 px-4 py-1.5 text-sm font-medium text-stone-600 hover:bg-stone-200"
        >
          반려
        </button>
        {publishConfigured.length > 0 ? (
          <button
            type="button"
            onClick={() => void doPublish()}
            disabled={publishing}
            className="rounded-full bg-violet-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
            title={`자동 발행: ${publishConfigured.join(', ')}`}
          >
            {publishing ? '발행 중…' : `자동 발행 (${publishConfigured.join(', ')})`}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setStatus('published')}
          className="rounded-full bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-500"
        >
          발행 완료 표시
        </button>
      </div>
      {publishMsg ? <p className="mt-2 text-xs text-stone-500">{publishMsg}</p> : null}
      {pausedWarning ? (
        <p className="mt-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
          ⚠️ {pausedWarning}
        </p>
      ) : null}
    </div>
  )
}
