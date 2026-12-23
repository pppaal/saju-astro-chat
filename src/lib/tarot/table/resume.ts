// src/lib/tarot/table/resume.ts
//
// 로그인하고 돌아왔을 때와 새로고침했을 때 하던 자리로 돌려놓는다.
//
// 이 탭의 sessionStorage 에만 두고 주소에는 절대 싣지 않는다 — 누가 보낸 링크로 리딩이 시작되면
// 본인이 누르지 않은 크레딧이 쓰인다. 리딩 글은 저장하지 않는다: turnId 로 서버에서 다시 받고
// (/interpret-stream/result), 없으면 같은 뽑기 열쇠로 다시 청해 무료로 받는다. 되묻는 질문에 주고받은 말은
// 다시 받을 길이 없으므로(값은 이미 쓰였다) 여기 함께 둔다.

import { askBackById, askBackFor } from './askBack'
import {
  DECK_PLACES,
  initialTable,
  KEEP_LINE_MAX,
  type Kept,
  type ReplyTurn,
  type TableState,
} from './machine'
import { seatsFor } from './seats'
import { LIMITS, TABLE_COUNTS, type AskAnswer, type DrawnCard, type TableCount } from './types'

export const RESUME_KEY = 'tarot:table'
export const RESUME_TTL_MS = 2 * 60 * 60 * 1000

interface Resume {
  readonly v: 1
  readonly savedAt: number
  readonly step: 'choose' | 'signIn' | 'dealt'
  readonly question: string
  readonly readerLang: 'en' | 'ko'
  readonly told: AskAnswer | null
  readonly count: TableCount
  readonly picks: readonly number[]
  readonly drawn: readonly DrawnCard[] | null
  readonly drawKey: string | null
  readonly turnId: string | null
  readonly turned: number
  readonly check: 'yes' | 'no' | null
  readonly readingId: string | null
  /** 답까지 와 있었는가. */
  readonly answered: boolean
  readonly replies: readonly ReplyTurn[]
  readonly kept: Kept | null
}

/** 답을 기다리던 말은 "못 받은 말"로 남긴다. 저절로 다시 보내지 않고, 손님이 다시 보내면 같은 요청이 된다. */
const interrupted = (reply: ReplyTurn): ReplyTurn =>
  reply.status === 'sending'
    ? { ...reply, status: 'failed', problem: 'error', refund: 'checking', lost: true }
    : reply

/** 남겨 둘 것이 있으면 문자열, 없으면 null(→ 지운다). */
export function toResume(state: TableState, now: number): string | null {
  const dealt = Boolean(state.drawn && state.drawKey)
  if (state.step === 'care' || (!dealt && state.picks.length === 0)) return null
  // 돌려받았거나 쓰인 적 없는 리딩은 다음 요청에 크레딧이 다시 쓰인다. 새로고침만으로 쓰이지 않게
  // 카드를 도로 덮어 두고, 값이 적힌 단추를 다시 누르게 한다.
  const { status, refund } = state.reading
  const unpaid = status === 'failed' && refund !== 'checking'
  const resume: Resume = {
    v: 1,
    savedAt: now,
    // 뽑는 중(deal)에 끊겼으면 로그인 단계로 돌아가 다시 뽑는다 — 뽑기에는 값이 없다.
    step: dealt ? 'dealt' : state.picks.length === state.count ? 'signIn' : 'choose',
    question: state.question,
    readerLang: state.readerLang,
    told: state.told,
    count: state.count,
    picks: state.picks,
    drawn: state.drawn,
    drawKey: state.drawKey,
    turnId: unpaid ? null : state.turnId,
    turned: unpaid ? 0 : state.turned,
    check: unpaid ? null : state.check,
    readingId: unpaid ? null : state.readingId,
    answered: !unpaid && (state.step === 'answer' || state.step === 'keep'),
    replies: state.replies.map(interrupted),
    kept: state.kept,
  }
  return JSON.stringify(resume)
}

const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max

const text = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v !== '' && v.length <= max ? v : null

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

/** 남겨 둔 것을 상태로. 오래됐거나 어긋나면 null — 처음 화면으로 간다. */
export function fromResume(raw: string | null, now: number): TableState | null {
  let r: Partial<Record<keyof Resume, unknown>>
  try {
    const parsed: unknown = JSON.parse(raw ?? 'null')
    if (typeof parsed !== 'object' || parsed === null) return null
    r = parsed
  } catch {
    return null
  }
  const age = typeof r.savedAt === 'number' ? now - r.savedAt : NaN
  const question = text(r.question, LIMITS.question)
  const count = TABLE_COUNTS.find((n) => n === r.count)
  if (r.v !== 1 || !(age >= 0 && age <= RESUME_TTL_MS) || !question || !count) return null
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
    deck: 'fan',
    picks: r.picks as number[],
  }
  if (r.step === 'choose') return { ...base, step: 'choose' }
  if (r.step === 'signIn') return r.picks.length === count ? { ...base, step: 'signIn' } : null

  const drawn = drawnFrom(r.drawn, count)
  const drawKey = text(r.drawKey, 200)
  if (r.step !== 'dealt' || !drawn || !drawKey || !isInt(r.turned, 0, count)) return null
  const dealt: TableState = { ...base, drawn, drawKey, step: 'turn' }
  if (r.turned === 0) return dealt
  const turnId = text(r.turnId, 80)
  if (!turnId) return null
  const answered = r.answered === true && r.turned === count
  return {
    ...dealt,
    step: answered ? 'answer' : 'read',
    turnId,
    turned: r.turned,
    at: r.turned - 1,
    check: r.check === 'yes' || r.check === 'no' ? r.check : null,
    readingId: text(r.readingId, 80),
    replies: repliesFrom(r.replies),
    kept: keptFrom(r.kept),
    // 글은 다시 받아야 한다. 화면은 되찾기(recover)부터 하고, 없으면 같은 열쇠로 read 를 부른다.
    reading: {
      ...initialTable.reading,
      status: 'asked',
      cards: Array.from({ length: count }, () => null),
    },
  }
}

function store(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null // 저장소가 막힌 브라우저 — 이어 하기만 빠진다.
  }
}

export function rememberTable(state: TableState, now: number = Date.now()): void {
  const raw = toResume(state, now)
  try {
    if (raw) store()?.setItem(RESUME_KEY, raw)
    else store()?.removeItem(RESUME_KEY)
  } catch {
    // 용량 초과 등 — 이어 하기만 빠진다.
  }
}

export function recallTable(now: number = Date.now()): TableState | null {
  try {
    return fromResume(store()?.getItem(RESUME_KEY) ?? null, now)
  } catch {
    return null
  }
}
