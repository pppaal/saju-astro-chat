// src/lib/tarot/table/resume.ts
//
// 로그인하고 돌아왔을 때와 새로고침했을 때 하던 자리로 돌려놓는다.
//
// 이 탭의 sessionStorage 에만 두고 주소에는 절대 싣지 않는다 — 누가 보낸 링크로 리딩이 시작되면
// 본인이 누르지 않은 크레딧이 쓰인다. 리딩 글은 저장하지 않는다: 서버에서 값 없이 다시 받고(client.ts 의
// recover), 거기 없으면 카드를 도로 덮어 손님이 다시 누르게 한다. 되묻는 질문에 주고받은 말은 다시 받을
// 길이 없으므로(값은 이미 쓰였다) 여기 함께 둔다.
//
// 지켜야 할 것:
//  - 로그인한 사람의 자리에는 그 사람의 id 를 적는다. 다른 사람이나 로그인하지 않은 사람에게는 열리지 않는다.
//  - 카드를 받은 때(dealtAt)는 다시 적지 않는다. 서버의 열쇠보다 오래 살면 이미 낸 리딩에 또 값을 묻게 된다.

import { askBackById, askBackFor } from './askBack'
import type { CareKind } from './care'
import {
  DECK_PLACES,
  initialTable,
  KEEP_LINE_MAX,
  type Kept,
  type ReplyTurn,
  type TableState,
} from './machine'
import { seatsFor } from './seats'
import { twoQuestionsIn } from './topic'
import { LIMITS, TABLE_COUNTS, type AskAnswer, type DrawnCard, type TableCount } from './types'

/** lib/auth/clearClientCache.ts 가 로그아웃할 때 이 이름을 지운다. */
export const RESUME_KEY = 'tarot:table'
/** 카드를 받기 전: 마지막으로 만진 때부터. */
export const RESUME_TTL_MS = 2 * 60 * 60 * 1000
/** 카드를 받은 뒤: 받은 때부터. 서버의 뽑기 열쇠와 저장된 답은 여섯 시간 산다. */
export const DEALT_TTL_MS = 5 * 60 * 60 * 1000

/** 카드를 받기 전에 되살리는 단계. 첫 화면에는 한 번 낸 질문이 있을 때만 되살릴 것이 있다. */
const BEFORE = ['ask', 'split', 'askBack', 'mix', 'choose', 'signIn'] as const
type Before = (typeof BEFORE)[number]

interface Resume {
  readonly v: 2
  /** 누구의 자리인가. 로그인하지 않은 손님이면 null — 로그인하고 돌아온 사람이 이어받는다. */
  readonly user: string | null
  readonly savedAt: number
  readonly step: Before | 'dealt'
  readonly question: string
  readonly readerLang: 'en' | 'ko'
  readonly told: AskAnswer | null
  readonly count: TableCount
  readonly picks: readonly number[]
  readonly drawn: readonly DrawnCard[] | null
  readonly drawKey: string | null
  readonly dealtAt: number | null
  readonly turnId: string | null
  readonly askedAt: number | null
  readonly covered: boolean
  readonly turned: number
  readonly readingId: string | null
  /** 답까지 와 있었는가. */
  readonly answered: boolean
  readonly replies: readonly ReplyTurn[]
  readonly draft: string | null
  readonly kept: Kept | null
  /** 도움 안내를 보고 있었으면 그 안내로 돌아온다. */
  readonly care: CareKind | null
}

/** 답을 기다리던 말은 "못 받은 말"로 남긴다. 저절로 다시 보내지 않고, 손님이 다시 보내면 같은 요청이 된다. */
const interrupted = (reply: ReplyTurn): ReplyTurn =>
  reply.status === 'sending'
    ? { ...reply, status: 'failed', problem: 'error', refund: 'checking', lost: true }
    : reply

function stepOf(state: TableState): Resume['step'] | null {
  if (state.drawn && state.drawKey && state.dealtAt !== null) return 'dealt'
  // 도움 안내로 온 말은 남기지 않는다. 카드를 받기 전이면 되살릴 것도 없다.
  if (state.step === 'care') return null
  // 뽑는 중(deal)에 끊겼으면 로그인 단계로 돌아가 다시 뽑는다 — 뽑기에는 값이 없다.
  if (state.step === 'deal') return 'signIn'
  return BEFORE.find((step) => step === state.step) ?? null
}

/** 남겨 둘 것이 있으면 문자열, 없으면 null(→ 지운다). */
export function toResume(state: TableState, user: string | null, now: number): string | null {
  const step = stepOf(state)
  // 카드는 로그인한 사람만 받는다.
  if (!step || (step === 'dealt' && !user) || (step === 'ask' && !state.question)) return null
  // 돌려받았거나 쓰인 적 없는 리딩은 다음 요청에 크레딧이 다시 쓰인다. 새로고침만으로 쓰이지 않게
  // 카드를 도로 덮어 두고, 값이 적힌 단추를 다시 누르게 한다.
  const { status, refund } = state.reading
  const unpaid = status === 'failed' && refund !== 'checking'
  const care = state.step === 'care'
  // 서버가 질문을 보고 멈춘 자리다. 그 질문으로는 카드를 다시 펴지 않는다.
  if (care && unpaid) return null
  const at = care ? state.careFrom : state.step
  const resume: Resume = {
    v: 2,
    user,
    savedAt: now,
    step,
    question: state.question,
    readerLang: state.readerLang,
    told: state.told,
    count: state.count,
    picks: state.picks,
    drawn: state.drawn,
    drawKey: state.drawKey,
    dealtAt: state.dealtAt,
    turnId: unpaid ? null : state.turnId,
    askedAt: unpaid ? null : state.askedAt,
    covered: state.covered,
    turned: unpaid ? 0 : state.turned,
    readingId: unpaid ? null : state.readingId,
    answered: !unpaid && (at === 'answer' || at === 'keep'),
    replies: state.replies.map(interrupted),
    draft: state.draft,
    kept: state.kept,
    care: care ? state.careKind : null,
  }
  return JSON.stringify(resume)
}

const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max

const text = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v !== '' && v.length <= max ? v : null

/** now 보다 앞선 때이고 아직 ttl 안인가. */
const isFresh = (at: unknown, ttl: number, now: number): at is number =>
  typeof at === 'number' && now >= at && now - at <= ttl

function toldFrom(v: unknown): AskAnswer | null {
  const t = v as Partial<Record<'kind' | 'askId' | 'optionId' | 'text', unknown>> | null
  const ask = typeof t?.askId === 'string' ? askBackById(t.askId) : null
  if (!t || !ask) return null
  const askId = ask.id
  if (t.kind === 'option' && ask.options.some((o) => o.id === t.optionId)) {
    return { kind: 'option', askId, optionId: t.optionId as string }
  }
  const own = t.kind === 'own' ? text(t.text, LIMITS.ownAnswer) : null
  return own ? { kind: 'own', askId, text: own } : { kind: 'skip', askId }
}

function drawnFrom(v: unknown, count: number): DrawnCard[] | null {
  if (!Array.isArray(v) || v.length !== count) return null
  const ok = v.every(
    (d: Partial<DrawnCard> | null) =>
      isInt(d?.card?.id, 0, DECK_PLACES - 1) &&
      typeof d?.card?.name === 'string' &&
      typeof d.isReversed === 'boolean'
  )
  return ok ? (v as DrawnCard[]) : null
}

/** 끝난 말들과, 있으면 마지막에 못 보낸 말 하나. 어긋난 것은 버린다. */
function repliesFrom(v: unknown): ReplyTurn[] {
  if (!Array.isArray(v)) return []
  return v.flatMap((r: Partial<ReplyTurn> | null, i): ReplyTurn[] => {
    const said = text(r?.said, LIMITS.reply)
    const answer = text(r?.answer, 8000)
    const attempt = isInt(r?.attempt, 0, 99) ? r.attempt : 0
    if (!said) return []
    if (r?.status === 'done' && answer) {
      return [{ said, answer, status: 'done', problem: null, refund: null, lost: false, attempt }]
    }
    if (r?.status !== 'failed' || i !== v.length - 1 || !r.problem) return []
    const lost = r.lost === true
    // 이유는 다시 들어온 지금은 달라졌을 수 있다. 크레딧이 어떻게 됐는지만 남긴다.
    const refund = r.refund === 'back' || r.refund === 'notCharged' ? r.refund : 'checking'
    return [{ said, answer: '', status: 'failed', problem: 'error', refund, lost, attempt }]
  })
}

function keptFrom(v: unknown): Kept | null {
  const k = v as Partial<Record<keyof Kept, unknown>> | null
  if (!k || typeof k !== 'object') return null
  const on = typeof k.on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k.on) ? k.on : null
  return { on, line: text(k.line, KEEP_LINE_MAX) ?? '' }
}

export interface Left {
  readonly state: TableState
  readonly user: string | null
}

/** 남겨 둔 것을 상태로. 오래됐거나 어긋나면 null — 처음 화면으로 간다. */
export function fromResume(raw: string | null, now: number): Left | null {
  let r: Partial<Record<keyof Resume, unknown>>
  try {
    const parsed: unknown = JSON.parse(raw ?? 'null')
    if (typeof parsed !== 'object' || parsed === null) return null
    r = parsed
  } catch {
    return null
  }
  const user = text(r.user, 200)
  const question = text(r.question, LIMITS.question)
  const count = TABLE_COUNTS.find((n) => n === r.count)
  if (r.v !== 2 || !question || !count || (r.user !== null && !user)) return null
  if (!Array.isArray(r.picks) || r.picks.length > count) return null
  if (!r.picks.every((p) => isInt(p, 0, DECK_PLACES - 1))) return null

  const base: TableState = {
    ...initialTable,
    question,
    readerLang: r.readerLang === 'ko' ? 'ko' : 'en',
    askBack: askBackFor(question),
    told: toldFrom(r.told),
    count,
    seats: seatsFor(question, count),
    picks: r.picks as number[],
  }
  const before = BEFORE.find((step) => step === r.step)
  if (before) {
    if (!isFresh(r.savedAt, RESUME_TTL_MS, now)) return null
    const state = beforeDealt(base, before)
    return state && { state, user }
  }

  const drawn = drawnFrom(r.drawn, count)
  const drawKey = text(r.drawKey, 200)
  const { dealtAt } = r
  if (r.step !== 'dealt' || !user || !drawn || !drawKey || !isInt(r.turned, 0, count)) return null
  if (!isFresh(dealtAt, DEALT_TTL_MS, now)) return null
  const dealt: TableState = {
    ...base,
    deck: 'fan',
    step: 'turn',
    drawn,
    drawKey,
    dealtAt,
    covered: r.covered === true,
  }
  if (r.turned === 0) return { state: dealt, user }
  const turnId = text(r.turnId, 80)
  if (!turnId) return null
  const answered = r.answered === true && r.turned === count
  const step = answered ? 'answer' : 'read'
  const care = r.care === 'self' || r.care === 'home' ? r.care : null
  return {
    user,
    state: {
      ...dealt,
      step: care ? 'care' : step,
      careFrom: care && step,
      careKind: care,
      turnId,
      askedAt: isFresh(r.askedAt, DEALT_TTL_MS, now) ? r.askedAt : dealtAt,
      turned: r.turned,
      at: r.turned - 1,
      readingId: text(r.readingId, 80),
      replies: repliesFrom(r.replies),
      draft: typeof r.draft === 'string' && r.draft.length <= LIMITS.reply ? r.draft : null,
      kept: keptFrom(r.kept),
      // 글은 서버에서 다시 받아야 한다(recover).
      reading: {
        ...initialTable.reading,
        status: 'asked',
        cards: Array.from({ length: count }, () => null),
      },
    },
  }
}

function beforeDealt(base: TableState, step: Before): TableState | null {
  switch (step) {
    case 'ask':
      return { ...base, step, askBack: null, told: null, picks: [] }
    case 'split': {
      const split = twoQuestionsIn(base.question)
      return split && { ...base, step, split, askBack: null, picks: [] }
    }
    case 'askBack':
      return { ...base, step, told: null, picks: [] }
    case 'mix':
      return { ...base, step, picks: [] }
    case 'choose':
      return { ...base, step, deck: 'fan' }
    case 'signIn':
      return base.picks.length === base.count ? { ...base, step, deck: 'fan' } : null
  }
}

function store(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null // 저장소가 막힌 브라우저 — 이어 하기만 빠진다.
  }
}

export function rememberTable(
  state: TableState,
  user: string | null,
  now: number = Date.now()
): void {
  const raw = toResume(state, user, now)
  try {
    if (raw) store()?.setItem(RESUME_KEY, raw)
    else store()?.removeItem(RESUME_KEY)
  } catch {
    // 용량 초과 등 — 이어 하기만 빠진다.
  }
}

export function recallTable(now: number = Date.now()): Left | null {
  try {
    return fromResume(store()?.getItem(RESUME_KEY) ?? null, now)
  } catch {
    return null
  }
}
