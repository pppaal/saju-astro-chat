'use client'

// 소셜 에이전트 콘솔 — 운영자가 한국어로 지시하면 서버의 Claude 도구 루프가 소셜 기능을 부르고
// 진행 상황을 SSE 로 보낸다. 이 화면은 그 이벤트를 그리기만 한다(판단·실행은 서버).
//
// 상태의 원본은 서버다: 턴이 끝나면 대화(GET conversations/[id])와 부트스트랩(예산·감사 로그·
// 정지 상태)을 다시 읽어 맞춘다. 스트림 중의 아이템은 그때까지 보여 주는 임시본이다.
// 일시정지·방향 버튼은 에이전트와 무관한 별도 라우트라 에이전트가 꺼져 있어도 작동한다.

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AgentActionView,
  AgentBootstrap,
  AgentBudgetView,
  AgentViewItem,
  ConversationDetail,
  ConversationSummary,
  DirectionView,
  PauseStateView,
  PublishCardView,
} from '@/lib/social/agent/contract'
import { FailedBox, LoadingBox } from '../LoadState'
import {
  DEADLINE_KO,
  NOTICE_KO,
  THINKING_KO,
  agentBlockReasonKo,
  errorMessageKo,
  parseApiError,
  readJson,
  toolProgressKo,
  unwrapData,
} from './labels'
import { streamAgentTurn, type AgentSseEventWithId } from './sseClient'
import BudgetMini, { BudgetModeBadge } from './components/BudgetMini'
import ChatThread from './components/ChatThread'
import Composer from './components/Composer'
import ConfirmCard from './components/ConfirmCard'
import ConversationPicker from './components/ConversationPicker'
import DirectionPanel from './components/DirectionPanel'
import PauseControls, { PauseChip } from './components/PauseControls'
import RecentActions from './components/RecentActions'
import StepProgress from './components/StepProgress'

const API = '/api/admin/social/agent'
const STORAGE_KEY = 'admin.socialAgent.conversationId'
const POLL_MS = 3000
const DEFAULT_MAX_STEPS = 8

const EXAMPLES = [
  '오늘 상태 알려줘',
  '궁합 글 2개 더 써줘',
  '쓰레드는 내일 아침까지 멈춰',
  '지난주 제일 잘 된 글 뭐야?',
  '이번 주는 연애운 위주로 가자',
]

type Banner =
  | { kind: 'error'; messageKo: string; retryable: boolean; preStream: boolean }
  | { kind: 'deadline'; messageKo: string; pendingTools: number }
  | { kind: 'busy'; messageKo: string }
  | { kind: 'lost'; messageKo: string }

interface Progress {
  step: number
  maxSteps: number
  label: string
  turnUsd: number
}

// ---------------------------------------------------------------------------
// 작은 헬퍼
// ---------------------------------------------------------------------------

function readStoredId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function storeId(id: string | null) {
  try {
    if (id) window.localStorage.setItem(STORAGE_KEY, id)
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* 사생활 모드 등 — 기억만 못 할 뿐 */
  }
}

/** 서버 zod 의 uuid 검사를 통과하는 v4 UUID. */
function makeUuid(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const b = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b)
  else for (let i = 0; i < 16; i += 1) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : []
}

function parseBootstrap(json: unknown): AgentBootstrap | null {
  const data = unwrapData(json)
  if (!data || typeof data !== 'object') return null
  const o = data as Partial<AgentBootstrap>
  if (!o.agent || typeof o.agent !== 'object') return null
  return {
    agent: o.agent,
    budget: o.budget as AgentBudgetView,
    pause: o.pause as PauseStateView,
    direction: (o.direction ?? null) as DirectionView | null,
    conversations: asArray<ConversationSummary>(o.conversations),
    recentActions: asArray<AgentActionView>(o.recentActions),
    pendingCards: asArray<PublishCardView>(o.pendingCards),
  }
}

function parseDetail(json: unknown): ConversationDetail | null {
  const data = unwrapData(json)
  if (!data || typeof data !== 'object') return null
  const o = data as Partial<ConversationDetail>
  if (!o.conversation || typeof o.conversation !== 'object') return null
  return {
    conversation: o.conversation,
    items: asArray<AgentViewItem>(o.items),
    cards: asArray<PublishCardView>(o.cards),
  }
}

function parseNewId(json: unknown): string | null {
  const data = unwrapData(json)
  if (!data || typeof data !== 'object') return null
  const o = data as { id?: unknown; conversation?: { id?: unknown } }
  if (typeof o.id === 'string') return o.id
  if (typeof o.conversation?.id === 'string') return o.conversation.id
  return null
}

/** AdminNav(상단 sticky 헤더) 높이 — 모바일 상단 바를 그 아래에 붙이기 위해. */
function useNavOffset(): number {
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    const header = document.querySelector('header')
    if (!header) return
    const update = () => setOffset(Math.round(header.getBoundingClientRect().height))
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(header)
    return () => ro.disconnect()
  }, [])
  return offset
}

const CLOSED_KO: Record<'size_cap' | 'prompt_changed', string> = {
  size_cap: NOTICE_KO.size_cap,
  prompt_changed:
    'AI 비서가 새로워져서 이 대화에는 더 적을 수 없어요. [새 대화]로 이어가 주세요. (방향·초안·일시정지는 그대로예요)',
}

// ---------------------------------------------------------------------------
// 화면
// ---------------------------------------------------------------------------

export default function AgentClient() {
  const [bootLoading, setBootLoading] = useState(true)
  const [bootError, setBootError] = useState<string | null>(null)
  /** 대화를 읽지 못한 까닭 — 없으면 '새 대화'처럼 비어 보이므로 따로 말한다. */
  const [detailError, setDetailError] = useState<string | null>(null)
  const [retrying, setRetrying] = useState(false)
  const [agentInfo, setAgentInfo] = useState<AgentBootstrap['agent'] | null>(null)
  const [budget, setBudget] = useState<AgentBudgetView | null>(null)
  const [pause, setPause] = useState<PauseStateView | null>(null)
  const [direction, setDirection] = useState<DirectionView | null>(null)
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [actions, setActions] = useState<AgentActionView[]>([])
  const [otherPendingIds, setOtherPendingIds] = useState<string[]>([])

  const [activeId, setActiveId] = useState<string | null>(null)
  const [detail, setDetail] = useState<ConversationDetail | null>(null)
  const [liveItems, setLiveItems] = useState<AgentViewItem[]>([])
  const [cards, setCards] = useState<Record<string, PublishCardView>>({})

  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [stopping, setStopping] = useState(false)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [polling, setPolling] = useState(false)
  const [draft, setDraft] = useState('')
  const [creating, setCreating] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)

  const runningRef = useRef(false)
  const hasBootRef = useRef(false)
  // 늦게 도착한 다른 대화의 응답이 화면을 덮지 않도록, 지금 보고 있는 대화 id 를 바로 기록한다.
  const activeIdRef = useRef<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const navOffset = useNavOffset()

  const activate = useCallback((id: string | null) => {
    activeIdRef.current = id
    setActiveId(id)
    setDetailError(null)
    storeId(id)
  }, [])

  const mergeCards = useCallback((list: PublishCardView[]) => {
    if (list.length === 0) return
    setCards((prev) => {
      const next = { ...prev }
      for (const c of list) next[c.cardId] = c
      return next
    })
  }, [])

  // --- 부트스트랩(예산·정지·방향·대화 목록·최근 동작) -------------------------
  const loadBootstrap = useCallback(async (): Promise<AgentBootstrap | null> => {
    try {
      const res = await fetch(API, { cache: 'no-store' })
      const json = await readJson(res)
      const boot = res.ok ? parseBootstrap(json) : null
      if (!boot) {
        // 이미 한 번 받아 둔 게 있으면(턴 뒤 새로고침 실패 등) 이전 값을 그대로 두고 조용히 넘긴다.
        if (!hasBootRef.current) {
          setBootError(
            res.ok ? errorMessageKo('internal') : parseApiError(json, res.status).messageKo
          )
        }
        return null
      }
      hasBootRef.current = true
      setBootError(null)
      setAgentInfo(boot.agent)
      if (boot.budget) setBudget(boot.budget)
      if (boot.pause) setPause(boot.pause)
      setDirection(boot.direction)
      setConversations(boot.conversations)
      setActions(boot.recentActions)
      mergeCards(boot.pendingCards)
      setOtherPendingIds(boot.pendingCards.map((c) => c.cardId))
      return boot
    } catch {
      if (!hasBootRef.current) setBootError(errorMessageKo('network'))
      return null
    } finally {
      setBootLoading(false)
    }
  }, [mergeCards])

  const refreshSide = useCallback(() => {
    void loadBootstrap()
  }, [loadBootstrap])

  // --- 대화 상세(원본) ------------------------------------------------------
  const loadDetail = useCallback(
    async (id: string): Promise<ConversationDetail | null> => {
      try {
        const res = await fetch(`${API}/conversations/${encodeURIComponent(id)}`, {
          cache: 'no-store',
        })
        const json = await readJson(res)
        if (activeIdRef.current !== id) return null
        if (res.status === 404) {
          setDetail(null)
          activate(null)
          return null
        }
        const d = res.ok ? parseDetail(json) : null
        if (!d) {
          setDetailError(
            res.ok ? errorMessageKo('internal') : parseApiError(json, res.status).messageKo
          )
          return null
        }
        setDetailError(null)
        setDetail(d)
        mergeCards(d.cards)
        if (d.conversation.state === 'running' && !runningRef.current) setPolling(true)
        return d
      } catch {
        if (activeIdRef.current === id) setDetailError(errorMessageKo('network'))
        return null
      }
    },
    [activate, mergeCards]
  )

  const selectConversation = useCallback(
    (id: string) => {
      if (runningRef.current) return
      activate(id)
      setDetail(null)
      setLiveItems([])
      setBanner(null)
      setPolling(false)
      setPanelOpen(false)
      void loadDetail(id)
    },
    [activate, loadDetail]
  )

  // 부트스트랩 → 기억해 둔 대화(없으면 가장 최근의 열린 대화)를 연다.
  const openInitial = useCallback(
    (boot: AgentBootstrap) => {
      if (activeIdRef.current) return
      const stored = readStoredId()
      const pick =
        (stored && boot.conversations.some((c) => c.id === stored) ? stored : null) ??
        boot.conversations.find((c) => !c.closed)?.id ??
        null
      if (pick) {
        activate(pick)
        void loadDetail(pick)
      }
    },
    [activate, loadDetail]
  )

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const boot = await loadBootstrap()
      if (!cancelled && boot) openInitial(boot)
    })()
    return () => {
      cancelled = true
    }
  }, [loadBootstrap, openInitial])

  const retryBootstrap = async () => {
    setRetrying(true)
    const boot = await loadBootstrap()
    setRetrying(false)
    if (boot) openInitial(boot)
  }

  const retryDetail = async () => {
    if (!activeId) return
    setRetrying(true)
    await loadDetail(activeId)
    setRetrying(false)
  }

  // 페이지를 떠나면 읽기만 멈춘다(서버는 턴을 끝까지 돌리고 저장한다).
  useEffect(() => () => abortRef.current?.abort(), [])

  // 다른 창에서 진행 중이거나 연결이 끊겼을 때: 3초마다 상태를 본다.
  useEffect(() => {
    if (!polling || !activeId) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      const d = await loadDetail(activeId)
      if (cancelled) return
      if (d && d.conversation.state !== 'running') {
        setPolling(false)
        setLiveItems([])
        setBanner((b) => (b && (b.kind === 'busy' || b.kind === 'lost') ? null : b))
        refreshSide()
        return
      }
      timer = setTimeout(() => void tick(), POLL_MS)
    }
    timer = setTimeout(() => void tick(), POLL_MS)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [polling, activeId, loadDetail, refreshSide])

  // 새 아이템이 붙으면 아래로.
  useEffect(() => {
    if (liveItems.length > 0) endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [liveItems.length])

  // --- 새 대화 ---------------------------------------------------------------
  const createConversation = useCallback(async (): Promise<string | null> => {
    setCreating(true)
    try {
      const res = await fetch(`${API}/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const json = await readJson(res)
      const id = res.ok ? parseNewId(json) : null
      if (!id) {
        setBanner({
          kind: 'error',
          messageKo: res.ok
            ? errorMessageKo('internal')
            : parseApiError(json, res.status).messageKo,
          retryable: true,
          preStream: true,
        })
        return null
      }
      activate(id)
      setDetail(null)
      setLiveItems([])
      setBanner(null)
      setPolling(false)
      return id
    } catch {
      setBanner({
        kind: 'error',
        messageKo: errorMessageKo('network'),
        retryable: true,
        preStream: true,
      })
      return null
    } finally {
      setCreating(false)
    }
  }, [activate])

  const newConversation = async () => {
    if (runningRef.current) return
    setPanelOpen(false)
    const id = await createConversation()
    if (id) {
      void loadDetail(id)
      refreshSide()
    }
  }

  // --- SSE 이벤트 ------------------------------------------------------------
  const handleEvent = useCallback((ev: AgentSseEventWithId) => {
    const at = new Date().toISOString()
    switch (ev.event) {
      case 'turn_started':
        setBanner(null)
        break
      case 'step_started':
        setProgress((p) => ({
          step: ev.data.step,
          maxSteps: ev.data.maxSteps,
          label: THINKING_KO,
          turnUsd: p?.turnUsd ?? 0,
        }))
        break
      case 'tool_call': {
        const d = ev.data
        setLiveItems((prev) => [
          ...prev,
          {
            kind: 'tool',
            id: `live-tool-${d.toolUseId}`,
            name: d.name,
            labelKo: d.labelKo,
            ok: null,
            summaryKo: '',
            errorCode: null,
            at,
            turnId: d.turnId,
            step: d.step,
          },
        ])
        setProgress((p) => (p ? { ...p, label: toolProgressKo(d.name) } : p))
        break
      }
      case 'tool_result': {
        const d = ev.data
        setLiveItems((prev) =>
          prev.map((it) =>
            it.kind === 'tool' && it.id === `live-tool-${d.toolUseId}`
              ? { ...it, ok: d.ok, summaryKo: d.summaryKo, errorCode: d.errorCode }
              : it
          )
        )
        setProgress((p) => (p ? { ...p, label: THINKING_KO } : p))
        break
      }
      case 'assistant_text': {
        const d = ev.data
        setLiveItems((prev) => [
          ...prev,
          {
            kind: 'assistant',
            id: `live-${d.itemId}`,
            text: d.text,
            at,
            turnId: d.turnId,
            step: d.step,
          },
        ])
        break
      }
      case 'confirm_card': {
        const card = ev.data.card
        setCards((prev) => ({ ...prev, [card.cardId]: card }))
        setLiveItems((prev) => [
          ...prev,
          { kind: 'card', id: `live-card-${card.cardId}`, cardId: card.cardId, at },
        ])
        break
      }
      case 'cost': {
        const d = ev.data
        setBudget((b) =>
          b
            ? {
                ...b,
                agentTodayUsd: d.agentTodayUsd ?? b.agentTodayUsd + d.usd,
                agentDailyCapUsd: d.agentDailyCapUsd ?? b.agentDailyCapUsd,
                agentMonthUsd: b.agentMonthUsd + d.usd,
                monthSpentUsd: b.monthSpentUsd + d.usd,
              }
            : b
        )
        setProgress((p) => (p ? { ...p, turnUsd: d.turnUsd } : p))
        break
      }
      case 'notice': {
        const d = ev.data
        setLiveItems((prev) => [
          ...prev,
          {
            kind: 'notice',
            id: `live-notice-${ev.id ?? prev.length}`,
            code: d.code,
            messageKo: d.messageKo || NOTICE_KO[d.code],
            at,
          },
        ])
        break
      }
      case 'error': {
        const d = ev.data
        // busy 는 화면이 스스로 진행 상황을 다시 읽으므로(폴링) 서버 문구 대신 UI 문구를 쓴다.
        setBanner(
          d.code === 'busy'
            ? { kind: 'busy', messageKo: errorMessageKo('busy') }
            : {
                kind: 'error',
                messageKo: d.messageKo || errorMessageKo(d.code),
                retryable: d.retryable,
                preStream: d.turnId === null,
              }
        )
        break
      }
      case 'deadline':
        setBanner({
          kind: 'deadline',
          messageKo: ev.data.messageKo || DEADLINE_KO,
          pendingTools: ev.data.pendingTools,
        })
        break
      case 'done':
        setProgress(null)
        break
      default:
        break
    }
  }, [])

  // --- 턴 실행(메시지 / 이어서 진행) -----------------------------------------
  const runTurn = useCallback(
    async (id: string, url: string, body: unknown, sentText: string | null) => {
      runningRef.current = true
      setRunning(true)
      setStopping(false)
      setPolling(false)
      setProgress({
        step: 0,
        maxSteps: detail?.conversation.maxSteps ?? DEFAULT_MAX_STEPS,
        label: THINKING_KO,
        turnUsd: 0,
      })
      const ctrl = new AbortController()
      abortRef.current = ctrl
      const result = await streamAgentTurn(url, body, handleEvent, ctrl.signal)
      abortRef.current = null
      runningRef.current = false
      setRunning(false)
      setProgress(null)
      setStopping(false)
      if (result.aborted) return

      if (!result.streamed) {
        // 스트림 전 거절 — 서버는 아무것도 저장하지 않았다. 입력을 되돌려 준다.
        if (sentText) {
          setLiveItems([])
          setDraft((cur) => cur || sentText)
        }
        if (result.preStreamCode === 'busy') setPolling(true)
        if (
          result.preStreamCode === 'conversation_closed' ||
          result.preStreamCode === 'nothing_to_continue'
        ) {
          void loadDetail(id)
        }
        refreshSide()
        return
      }

      const fresh = await loadDetail(id)
      if (fresh) setLiveItems([])
      // done 없이 끊겼고 서버가 아직 돌고 있으면(또는 확인 불가) 3초마다 다시 본다.
      // 이미 끝났다면 방금 읽은 대화가 원본이라 따로 알릴 것이 없다.
      if (!result.gotDone && (!fresh || fresh.conversation.state === 'running')) {
        setBanner({ kind: 'lost', messageKo: errorMessageKo('stream_lost') })
        setPolling(true)
      }
      refreshSide()
    },
    [detail?.conversation.maxSteps, handleEvent, loadDetail, refreshSide]
  )

  const send = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || runningRef.current) return
    let id = activeId
    if (!id || detail?.conversation.closed) {
      id = await createConversation()
      if (!id) return
      refreshSide()
    }
    const clientMessageId = makeUuid()
    // 빠른 칩으로 보낸 경우엔 입력 중이던 글을 지우지 않는다.
    setDraft((d) => (d.trim() === trimmed ? '' : d))
    setBanner(null)
    setLiveItems([
      { kind: 'user', id: `local-${clientMessageId}`, text: trimmed, at: new Date().toISOString() },
    ])
    await runTurn(
      id,
      `${API}/conversations/${encodeURIComponent(id)}/messages`,
      { text: trimmed, clientMessageId },
      trimmed
    )
  }

  const continueTurn = async () => {
    if (!activeId || runningRef.current) return
    setBanner(null)
    setLiveItems([])
    await runTurn(
      activeId,
      `${API}/conversations/${encodeURIComponent(activeId)}/continue`,
      {},
      null
    )
  }

  const stop = async () => {
    if (!activeId) return
    setStopping(true)
    try {
      const res = await fetch(`${API}/conversations/${encodeURIComponent(activeId)}/stop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      if (!res.ok) {
        const json = await readJson(res)
        setStopping(false)
        setBanner({
          kind: 'error',
          messageKo: `멈추지 못했어요. ${parseApiError(json, res.status).messageKo}`,
          retryable: true,
          preStream: true,
        })
      }
    } catch {
      setStopping(false)
      setBanner({
        kind: 'error',
        messageKo: errorMessageKo('network'),
        retryable: true,
        preStream: true,
      })
    }
  }

  // --- 파생 값 ---------------------------------------------------------------
  const items = useMemo(() => [...(detail?.items ?? []), ...liveItems], [detail, liveItems])
  const closed = detail?.conversation.closed ?? null
  const canContinue =
    !running &&
    !polling &&
    !closed &&
    agentInfo?.enabled === true &&
    budget?.mode !== 'off' &&
    (banner?.kind === 'deadline' || detail?.conversation.state === 'can_continue')
  const remoteRunning = !running && (polling || detail?.conversation.state === 'running')

  const otherPending = otherPendingIds
    .map((id) => cards[id])
    .filter(
      (c): c is PublishCardView => !!c && c.status === 'pending' && c.conversationId !== activeId
    )

  let disabledReason: string | null = null
  if (bootLoading) disabledReason = '불러오는 중…'
  else if (!agentInfo)
    disabledReason = 'AI 비서를 불러오지 못했어요. 일시정지 버튼은 그대로 작동해요.'
  else if (!agentInfo.enabled) disabledReason = agentBlockReasonKo(agentInfo.reason)
  else if (closed) disabledReason = '읽기 전용 대화예요 — [새 대화]를 눌러 이어가 주세요.'
  else if (remoteRunning) disabledReason = '다른 창에서 진행 중이에요 — 끝나면 입력할 수 있어요.'
  const composerDisabled = running || disabledReason !== null

  // 제어판: 못 읽은 것을 '없다'고 말하지 않는다.
  const unread = bootLoading ? '불러오는 중…' : agentInfo ? null : '불러오지 못했어요.'

  const onPauseChange = useCallback((s: PauseStateView) => setPause(s), [])
  const onCardChange = useCallback(
    (c: PublishCardView) => setCards((prev) => ({ ...prev, [c.cardId]: c })),
    []
  )
  const onCardStale = useCallback(() => {
    if (activeId) void loadDetail(activeId)
  }, [activeId, loadDetail])

  // PauseControls: 부트스트랩 중엔 null(대기). 그 뒤 상태가 없으면(부트스트랩 실패 등)
  // undefined 를 넘겨 정지 라우트를 스스로 읽게 한다 — 에이전트와 무관하게 작동.
  const pauseProp: PauseStateView | null | undefined = bootLoading ? null : (pause ?? undefined)

  const title =
    detail?.conversation.title ||
    conversations.find((c) => c.id === activeId)?.title ||
    (activeId ? '대화' : '새 대화')

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-stone-900">소셜 에이전트</h1>
          <p className="mt-1 text-base leading-relaxed text-stone-600">
            소셜 글을 맡은 AI 비서에게 말로 시키는 곳이에요. AI 비서는 확인 카드를 눌러 줘야만 글을
            올려요. 일시정지 버튼은 AI 비서가 쉴 때도 바로 작동해요.
          </p>
        </div>
        <Link
          href="/admin/social"
          className="-my-3 inline-flex min-h-[44px] items-center text-sm font-medium text-sky-700 underline underline-offset-2"
        >
          소셜 자동화 →
        </Link>
      </div>

      {/* 모바일 상단 바: 정지 상태 + 예산 모드 + 제어판 */}
      <div
        className="sticky z-10 -mx-5 mb-3 flex flex-wrap items-center gap-2 border-b border-stone-200 bg-stone-50/95 px-5 py-2 backdrop-blur lg:hidden"
        style={{ top: navOffset }}
      >
        <PauseChip view={pause} failed={!bootLoading && !agentInfo} />
        {budget ? <BudgetModeBadge mode={budget.mode} /> : null}
        <button
          type="button"
          onClick={() => setPanelOpen((o) => !o)}
          aria-expanded={panelOpen}
          aria-controls="agent-control-panel"
          className="ml-auto rounded-full border border-stone-300 bg-white px-4 py-1 text-base font-medium text-stone-700"
        >
          {panelOpen ? '제어판 닫기' : '제어판'}
        </button>
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6">
        <aside
          id="agent-control-panel"
          aria-label="제어판"
          className={`${panelOpen ? 'block' : 'hidden'} mb-4 space-y-3 lg:order-2 lg:mb-0 lg:block`}
        >
          <PauseControls state={pauseProp} onChange={onPauseChange} onAction={refreshSide} />
          <BudgetMini budget={budget} unread={unread} />
          {agentInfo ? (
            <DirectionPanel direction={direction} onChange={setDirection} onAction={refreshSide} />
          ) : null}
          <RecentActions actions={actions} unread={unread} />
          <ConversationPicker
            conversations={conversations}
            activeId={activeId}
            onSelect={selectConversation}
            onNew={() => void newConversation()}
            disabled={running}
            creating={creating}
            unread={unread}
          />
        </aside>

        <section aria-label="AI 비서와 대화" className="min-w-0 lg:order-1">
          {bootError ? (
            <FailedBox
              what="소셜 에이전트를"
              reason={bootError}
              onRetry={() => void retryBootstrap()}
              retrying={retrying}
            />
          ) : null}

          {otherPending.length > 0 ? (
            <div className="mb-3 space-y-2">
              <p className="text-base font-semibold text-stone-600">
                다른 대화에서 확인을 기다리는 게시 카드
              </p>
              {otherPending.map((c) => (
                <ConfirmCard
                  key={c.cardId}
                  card={c}
                  onChange={onCardChange}
                  onAction={refreshSide}
                />
              ))}
            </div>
          ) : null}

          {/* 불러오지 못했으면 쓸 수 없는 '새 대화' 안내를 보이지 않는다. */}
          {bootError && items.length === 0 && !detailError ? null : (
            <div className="rounded-xl border border-stone-200 bg-white p-3 shadow-sm sm:p-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-800">
                  {title}
                </p>
                {closed ? (
                  <span className="rounded bg-stone-200 px-1.5 py-0.5 text-[11px] font-medium text-stone-600">
                    읽기 전용
                  </span>
                ) : null}
                {running || remoteRunning ? (
                  <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-medium text-violet-700">
                    진행 중
                  </span>
                ) : null}
              </div>

              {items.length === 0 && detailError ? (
                <FailedBox
                  what="이 대화를"
                  reason={detailError}
                  onRetry={() => void retryDetail()}
                  retrying={retrying}
                />
              ) : items.length === 0 && (bootLoading || (activeId !== null && !detail)) ? (
                <LoadingBox />
              ) : items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-stone-300 px-4 py-8 text-center">
                  <p className="text-sm text-stone-600">무엇을 할까요? 이렇게 말해 보세요.</p>
                  <ul className="mt-2 flex flex-wrap justify-center gap-1.5">
                    {EXAMPLES.map((e) => (
                      <li
                        key={e}
                        className="rounded-full bg-stone-100 px-2.5 py-1 text-xs text-stone-600"
                      >
                        {e}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <ChatThread
                  items={items}
                  cards={cards}
                  onCardChange={onCardChange}
                  onCardStale={onCardStale}
                  onAction={refreshSide}
                />
              )}
              <div ref={endRef} />
            </div>
          )}

          {/* 입력 독 — 화면 아래에 붙는다(모바일 안전 영역 포함). */}
          <div className="sticky bottom-0 z-10 -mx-5 mt-3 space-y-2 border-t border-stone-200 bg-stone-50/95 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:mx-0 lg:rounded-xl lg:border lg:px-3">
            {closed ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-stone-100 px-3 py-2 text-base text-stone-700">
                <span className="min-w-0 flex-1">{CLOSED_KO[closed]}</span>
                <button
                  type="button"
                  onClick={() => void newConversation()}
                  disabled={creating}
                  className="rounded-full bg-stone-900 px-3 py-1 text-base font-medium text-white disabled:opacity-50"
                >
                  새 대화
                </button>
              </div>
            ) : null}

            {banner?.kind === 'error' ? (
              <div role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-base text-rose-800">
                {banner.messageKo}
                {!banner.preStream && banner.retryable ? (
                  <span className="mt-0.5 block text-rose-600">
                    지금까지의 진행은 저장돼 있어요. 다시 말씀하시면 이어서 처리해요.
                  </span>
                ) : null}
              </div>
            ) : null}

            {banner?.kind === 'busy' || (remoteRunning && banner?.kind !== 'lost') ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-base text-violet-900">
                <span className="min-w-0 flex-1">
                  {banner?.kind === 'busy'
                    ? banner.messageKo
                    : '이 대화가 진행 중이에요 (다른 창 또는 이전 연결). 끝나면 자동으로 새로고침해요.'}
                </span>
                <button
                  type="button"
                  onClick={() => void stop()}
                  disabled={stopping}
                  className="rounded-full border border-violet-300 bg-white px-3 py-1 text-base font-medium disabled:opacity-50"
                >
                  {stopping ? '멈추는 중…' : '중지'}
                </button>
              </div>
            ) : null}

            {banner?.kind === 'lost' ? (
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-base text-amber-900">
                {banner.messageKo}
              </div>
            ) : null}

            {canContinue ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-base text-amber-900">
                <span className="min-w-0 flex-1">
                  {banner?.kind === 'deadline' ? banner.messageKo : DEADLINE_KO}
                  {banner?.kind === 'deadline' && banner.pendingTools > 0
                    ? ` (남은 작업 ${banner.pendingTools}개)`
                    : ''}
                </span>
                <button
                  type="button"
                  onClick={() => void continueTurn()}
                  className="rounded-full bg-amber-600 px-3 py-1 text-base font-semibold text-white hover:bg-amber-500"
                >
                  이어서 진행
                </button>
              </div>
            ) : null}

            {running && progress ? (
              <StepProgress
                step={progress.step}
                maxSteps={progress.maxSteps}
                label={progress.label}
                turnUsd={progress.turnUsd}
                onStop={() => void stop()}
                stopping={stopping}
              />
            ) : null}

            <Composer
              value={draft}
              onChange={setDraft}
              onSend={(t) => void send(t)}
              disabled={composerDisabled}
              disabledReason={running ? null : disabledReason}
              running={running}
            />
          </div>
        </section>
      </div>
    </div>
  )
}
