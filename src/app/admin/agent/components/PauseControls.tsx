'use client'

// 일시정지 스위치 — /admin/agent 와 /admin/social 에서 같이 쓴다.
// /api/admin/social/pause 만 부른다(LLM·에이전트 라우트 없음). 그래서 에이전트가 꺼져 있거나
// AI 예산이 바닥났거나 Claude 키가 없어도 항상 작동한다. 크론이 Redis 플래그를 직접 본다.
// [전체 정지]는 확인 창 없이 한 번에, [전체 재개]만 확인을 받는다.
// [전체 정지]는 게시·답글만 멈춘다 — 초안 생성은 바깥으로 나가는 동작이 아니고, 초안 크론은
// 하루 중 정해진 때(아래 DRAFT_TIMES)에만 돌아 그때 멈춰 있으면 그날 게시가 0 이 되기 때문.

import { useCallback, useEffect, useRef, useState } from 'react'
import { AUTOMATION_JOBS, cronTimesKst } from '@/lib/admin/automationJobs'
import type { PauseScope, PauseStateView, PauseTarget } from '@/lib/social/agent/contract'
import { NO_ANSWER } from '../../adminErrorMessages'
import { FailedBox } from '../../LoadState'
import {
  SCOPE_KO,
  formatEt,
  formatKst,
  nextEtNineAm,
  parseApiError,
  readJson,
  unwrapData,
} from '../labels'

const PAUSE_URL = '/api/admin/social/pause'
const ROWS: PauseScope[] = ['all', 'threads', 'instagram', 'replies', 'drafts']
const TARGETS: PauseTarget[] = ['threads', 'instagram', 'replies', 'drafts']
// 상단 요약 칩용 짧은 이름 — 폰 폭(360px)에서 한 줄에 들어가게.
const SHORT_KO: Record<PauseTarget, string> = {
  threads: '쓰레드',
  instagram: '인스타',
  replies: '답글',
  drafts: '초안',
}

/** 초안을 만드는 때 — '매일 5번, 17:35 · … (한국 시간)'. 자동화 상태 화면과 같은 목록에서. */
const DRAFT_TIMES = AUTOMATION_JOBS.filter((job) => job.id === 'social-drafts')
  .map((job) => cronTimesKst(job.crons))
  .join('')

type Preset = '1h' | '3h' | 'et9' | 'none'

function presetUntil(preset: Preset, now: Date): string | null {
  switch (preset) {
    case '1h':
      return new Date(now.getTime() + 3600_000).toISOString()
    case '3h':
      return new Date(now.getTime() + 3 * 3600_000).toISOString()
    case 'et9':
      return nextEtNineAm(now).at.toISOString()
    default:
      return null
  }
}

function isPauseView(v: unknown): v is PauseStateView {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return typeof o.readable === 'boolean' && !!o.effective && typeof o.effective === 'object'
}

/** 응답 data 가 PauseStateView 자체이거나 { pause | state: PauseStateView } 인 경우 모두 받는다. */
function pickPauseView(json: unknown): PauseStateView | null {
  const data = unwrapData(json)
  if (isPauseView(data)) return data
  if (data && typeof data === 'object') {
    const o = data as Record<string, unknown>
    if (isPauseView(o.pause)) return o.pause
    if (isPauseView(o.state)) return o.state
  }
  return null
}

/**
 * 정지 실패 문구는 서버가 다시 읽어 본 결과를 따른다: write_failed(저장소 장애 — 이미 멈춤)와
 * write_failed_live(저장만 실패 — 아직 게시 중)를 구분한다. 일반 503 을 "이미 멈춰 있다"로
 * 바꿔 말하지 않는다.
 */
function pauseErrorText(json: unknown, status: number): string {
  return parseApiError(json, status).messageKo
}

/** "한국 12/10 23:00 (미국 동부 12/10 09:00)" — 폰에서도 보이게 두 시간대를 함께 쓴다. */
export function kstEtText(iso: string): string {
  return `${formatKst(iso)} (${formatEt(iso)})`
}

function untilText(until: string | null): string {
  return until ? `${kstEtText(until)}까지` : '재개할 때까지'
}

interface Chip {
  text: string
  tone: 'ok' | 'paused' | 'unknown'
  title?: string
}

function rowChip(view: PauseStateView, scope: PauseScope): Chip {
  if (!view.readable) {
    return scope === 'drafts'
      ? { text: '상태 확인 불가 — 초안 생성은 계속', tone: 'unknown' }
      : { text: '상태 확인 불가 — 게시·답글은 멈춤', tone: 'unknown' }
  }
  if (scope === 'all') {
    const flag = view.flags.all
    return flag
      ? {
          text: `정지 · ${untilText(flag.until)}`,
          tone: 'paused',
          title: flag.until ? formatEt(flag.until) : undefined,
        }
      : { text: '진행 중', tone: 'ok' }
  }
  const eff = view.effective[scope]
  if (!eff?.paused) return { text: '진행 중', tone: 'ok' }
  if (eff.by === 'all') return { text: '정지 (전체 정지 때문)', tone: 'paused' }
  if (eff.by === 'unknown') return { text: '상태 확인 불가 — 게시·답글은 멈춤', tone: 'unknown' }
  return {
    text: `정지 · ${untilText(eff.until)}`,
    tone: 'paused',
    title: eff.until ? formatEt(eff.until) : undefined,
  }
}

const CHIP_STYLE: Record<Chip['tone'], string> = {
  ok: 'bg-emerald-100 text-emerald-800',
  paused: 'bg-rose-100 text-rose-800',
  unknown: 'bg-amber-100 text-amber-800',
}

/** 상단 요약 칩(모바일 바 등)에서 쓰는 한 줄 요약. failed = 읽으려다 실패해서 모른다. */
export function pauseSummary(view: PauseStateView | null | undefined, failed = false): Chip {
  if (!view) return { text: failed ? '정지 상태 모름' : '정지 상태 확인 중', tone: 'unknown' }
  if (!view.readable) return { text: '정지 상태 확인 불가', tone: 'unknown' }
  if (view.flags.all) return { text: '전체 정지', tone: 'paused' }
  const paused = TARGETS.filter((t) => view.effective[t]?.paused)
  if (paused.length === 0) return { text: '자동 진행 중', tone: 'ok' }
  return { text: `정지: ${paused.map((t) => SHORT_KO[t]).join('·')}`, tone: 'paused' }
}

export function PauseChip({
  view,
  failed = false,
}: {
  view: PauseStateView | null | undefined
  failed?: boolean
}) {
  const chip = pauseSummary(view, failed)
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-base font-semibold ${CHIP_STYLE[chip.tone]}`}
    >
      {chip.text}
    </span>
  )
}

export interface PauseControlsProps {
  /** 부모가 이미 읽은 상태(에이전트 부트스트랩). undefined 면 스스로 GET 한다. */
  state?: PauseStateView | null
  /** 정지/재개가 반영된 새 상태 */
  onChange?: (state: PauseStateView) => void
  /** 버튼 동작이 끝난 뒤(감사 로그 새로고침 등) */
  onAction?: () => void
}

export default function PauseControls({ state, onChange, onAction }: PauseControlsProps) {
  const [view, setView] = useState<PauseStateView | null>(state ?? null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [presets, setPresets] = useState<Record<PauseScope, Preset>>({
    all: 'none',
    threads: 'none',
    instagram: 'none',
    replies: 'none',
    drafts: 'none',
  })
  const [reason, setReason] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  // 부모가 새 상태를 내려주면 따라간다.
  useEffect(() => {
    if (state) setView(state)
  }, [state])

  // 콜백은 ref 로 들고 있어 load 의 정체성이 바뀌지 않게 한다(자체 GET 이 반복되지 않도록).
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(PAUSE_URL, { cache: 'no-store' })
      const json = await readJson(res)
      const next = res.ok ? pickPauseView(json) : null
      if (next) {
        setView(next)
        setLoadFailed(false)
        onChangeRef.current?.(next)
        return next
      }
      setLoadFailed(true)
    } catch {
      setLoadFailed(true)
    } finally {
      setLoading(false)
    }
    return null
  }, [])

  // 부모가 상태를 주지 않으면(소셜 페이지, 부트스트랩 실패) 스스로 읽는다.
  const selfLoad = state === undefined
  useEffect(() => {
    if (selfLoad) void load()
  }, [selfLoad, load])

  const apply = useCallback(
    async (next: PauseStateView | null) => {
      const resolved = next ?? (await load())
      if (resolved) {
        setView(resolved)
        onChangeRef.current?.(resolved)
      }
      onAction?.()
      return resolved
    },
    [load, onAction]
  )

  const pause = async (scope: PauseScope, preset: Preset) => {
    setPending(`pause:${scope}`)
    setMessage(null)
    try {
      const until = presetUntil(preset, new Date())
      const trimmed = reason.trim()
      const body: { scope: PauseScope; until: string | null; reason?: string } = { scope, until }
      if (trimmed) body.reason = trimmed.slice(0, 200)
      const res = await fetch(PAUSE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await readJson(res)
      if (!res.ok) {
        setMessage({ tone: 'error', text: pauseErrorText(json, res.status) })
        // 실패 뒤엔 실제 상태를 다시 읽어 칩이 사실을 보여 주게 한다.
        void load()
        return
      }
      await apply(pickPauseView(json))
      setReason('')
      setMessage({
        tone: 'ok',
        text: `${SCOPE_KO[scope]} 정지했어요 · ${untilText(until)}`,
      })
    } catch {
      setMessage({ tone: 'error', text: `정지됐는지 알 수 없어요. ${NO_ANSWER}` })
      void load()
    } finally {
      setPending(null)
    }
  }

  const resume = async (scope: PauseScope) => {
    if (
      scope === 'all' &&
      !window.confirm(
        '모든 일시정지를 해제할까요? 쓰레드·인스타그램 게시, 댓글 답글, 초안 생성 정지가 모두 풀려요. 멈춰 있는 동안 지나간 게시 시간은 다시 채우지 않아요.'
      )
    ) {
      return
    }
    setPending(`resume:${scope}`)
    setMessage(null)
    try {
      const res = await fetch(`${PAUSE_URL}?scope=${encodeURIComponent(scope)}`, {
        method: 'DELETE',
      })
      const json = await readJson(res)
      if (!res.ok) {
        setMessage({ tone: 'error', text: pauseErrorText(json, res.status) })
        void load()
        return
      }
      const next = await apply(pickPauseView(json))
      const stillByAll = scope !== 'all' && next?.effective[scope as PauseTarget]?.by === 'all'
      setMessage({
        tone: 'ok',
        text: stillByAll
          ? `${SCOPE_KO[scope]} 정지를 풀었지만, 전체 정지가 켜져 있어 아직 멈춰 있어요.`
          : scope === 'all'
            ? '전체 재개했어요. 모든 일시정지가 풀렸어요.'
            : `${SCOPE_KO[scope]} 재개했어요.`,
      })
    } catch {
      setMessage({ tone: 'error', text: `재개됐는지 알 수 없어요. ${NO_ANSWER}` })
      void load()
    } finally {
      setPending(null)
    }
  }

  const allPaused = !!view?.readable && !!view.flags.all
  const presetOptions: Array<{ value: Preset; label: string }> = [
    { value: '1h', label: '1시간' },
    { value: '3h', label: '3시간' },
    { value: 'et9', label: '미국 동부 아침 9시까지' },
    { value: 'none', label: '해제할 때까지' },
  ]

  return (
    <section
      aria-label="일시정지"
      className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-semibold text-stone-600">⏸️ 일시정지 (AI 없이도 바로 적용)</p>
        <PauseChip view={view} failed={loadFailed} />
      </div>

      <button
        type="button"
        onClick={() => void pause('all', 'none')}
        disabled={pending !== null || allPaused}
        className="w-full rounded-xl bg-rose-600 px-4 py-3 text-base font-bold text-white shadow-sm transition hover:bg-rose-500 disabled:opacity-60"
      >
        {allPaused ? '전체 정지됨' : pending === 'pause:all' ? '정지하는 중…' : '⏹ 전체 정지'}
      </button>
      <p className="mt-1 text-base leading-relaxed text-stone-600">
        자동 게시·댓글 답글을 바로 멈춰요. 초안 생성은 계속돼요. 직접 누르는 게시 버튼은 계속 쓸 수
        있어요.
      </p>

      {loadFailed && !view ? (
        <div className="mt-3">
          <FailedBox
            what="정지 상태를"
            reason="‘전체 정지’ 버튼은 그대로 눌러도 돼요."
            onRetry={() => void load()}
            retrying={loading}
          />
        </div>
      ) : null}

      <label className="mt-3 block text-base font-medium text-stone-600">
        사유 (선택)
        <input
          type="text"
          value={reason}
          maxLength={200}
          onChange={(e) => setReason(e.target.value)}
          placeholder="예: 이벤트 준비 중"
          className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 text-base text-stone-800"
        />
      </label>

      <ul className="mt-3 divide-y divide-stone-100">
        {ROWS.map((scope) => {
          const chip = view ? rowChip(view, scope) : null
          const ownFlag = view?.flags[scope]
          const canResume = !!ownFlag || (view !== null && !view.readable)
          const busy = pending !== null
          return (
            <li key={scope} className="py-2" data-testid={`pause-row-${scope}`}>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-base font-semibold text-stone-800">{SCOPE_KO[scope]}</span>
                {chip ? (
                  <span
                    title={chip.title}
                    className={`rounded-full px-2.5 py-0.5 text-base font-medium ${CHIP_STYLE[chip.tone]}`}
                  >
                    {chip.text}
                  </span>
                ) : (
                  <span className="text-base text-stone-500">
                    {loadFailed ? '모름' : '확인 중…'}
                  </span>
                )}
              </div>
              {ownFlag?.reason ? (
                <p className="mt-0.5 break-words text-base text-stone-600">
                  사유: {ownFlag.reason} · {ownFlag.via === 'agent' ? 'AI 비서' : '버튼'}
                </p>
              ) : null}
              {scope === 'drafts' ? (
                <p
                  className="mt-1 text-base leading-relaxed text-stone-600"
                  data-testid="drafts-window-note"
                >
                  초안은 {DRAFT_TIMES}에 만들어져요. 그때 계속 멈춰 있으면 그날 초안이 없어요. 다시
                  켠 뒤 소셜 화면에서{' '}
                  <span className="whitespace-nowrap">‘이 날짜 초안 생성’을</span> 눌러 주세요.
                </p>
              ) : null}
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <select
                  aria-label={`${SCOPE_KO[scope]} 정지 기간`}
                  value={presets[scope]}
                  onChange={(e) =>
                    setPresets((prev) => ({ ...prev, [scope]: e.target.value as Preset }))
                  }
                  className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-base text-stone-700"
                >
                  {presetOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void pause(scope, presets[scope])}
                  disabled={busy}
                  aria-label={`${SCOPE_KO[scope]} 정지`}
                  className="rounded-full bg-stone-900 px-4 py-1 text-base font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
                >
                  {pending === `pause:${scope}` ? '정지 중…' : '정지'}
                </button>
                {canResume ? (
                  <button
                    type="button"
                    onClick={() => void resume(scope)}
                    disabled={busy}
                    aria-label={scope === 'all' ? '전체 재개' : `${SCOPE_KO[scope]} 재개`}
                    className="rounded-full border border-emerald-300 bg-emerald-50 px-4 py-1 text-base font-medium text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                  >
                    {pending === `resume:${scope}`
                      ? '재개 중…'
                      : scope === 'all'
                        ? '전체 재개'
                        : '재개'}
                  </button>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>

      {message ? (
        <p
          role="status"
          className={`mt-2 rounded-lg px-3 py-2 text-base ${
            message.tone === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'
          }`}
        >
          {message.text}
        </p>
      ) : null}
    </section>
  )
}
