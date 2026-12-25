// src/lib/tarot/table/machine.ts
//
// 타로 테이블의 순서. 순수 함수 하나(tableReducer)라 화면 없이 처음부터 끝까지 시험할 수 있다.
//
//   ask → (split) → askBack → mix → choose → (signIn) → deal → turn ⇄ read → answer → keep
//                                                  어디서든 → care (도움 전화 안내)
//
// 지켜야 할 것:
//  - 지금 단계에 맞지 않는 사건은 상태를 그대로 돌려준다 → 두 번 누르기 · 늦게 온 응답이 해를 끼치지 않는다.
//  - 카드는 서버가 뽑는다. picks 는 뒷면의 자리일 뿐이라 어떤 카드가 나올지와 상관없다.
//  - 크레딧은 첫 카드를 뒤집을 때(첫 TURN) 한 번 쓰인다. 되묻는 질문의 답(REPLY)은 따로 1크레딧.
//  - 사용자가 글을 적는 모든 곳(질문 · 직접 쓴 답 · 마지막 답 · 간직할 때 적는 말)은 여기서 도움이 먼저인
//    말인지부터 본다(care.ts).

import { chatReplyLang } from '@/i18n/localeSwitch'
import { tarotCreditCostFor } from '@/lib/tarot/tarot-spreads-data'
import { askBackFor } from './askBack'
import { careFor, type CareKind } from './care'
import { seatsFor } from './seats'
import type { TableStreamEvent } from './stream'
import { justThisOne, twoQuestionsIn } from './topic'
import {
  LIMITS,
  type AskAnswer,
  type AskBack,
  type CardReading,
  type DrawnCard,
  type Seat,
  type TableAnswer,
  type TableCount,
  type TableLang,
} from './types'

export type TableStep =
  | 'ask'
  | 'split'
  | 'askBack'
  | 'mix'
  | 'choose'
  | 'signIn'
  | 'deal'
  | 'turn'
  | 'read'
  | 'answer'
  | 'keep'
  | 'care'

/** 뒤집어 놓은 78장이 지금 어떤 모양인가. 화면만 쓰는 값이다. */
export type DeckShape = 'stack' | 'loose' | 'cut' | 'fan'

export type DealProblem = 'credits' | 'signIn' | 'busy' | 'error'

/**
 * 돌려받았는가. back = 서버가 환불을 확인했다 · checking = 아직 모른다 · notCharged = 쓰인 적이 없다.
 * back 일 때만 "돌려드렸다"고 말한다.
 */
export type RefundState = 'back' | 'checking' | 'notCharged'

export type ReadingStatus =
  /** 아직 첫 카드를 안 뒤집었다. */
  | 'idle'
  /** 요청을 보내야 한다(또는 보냈고 첫 글자를 기다린다). */
  | 'asked'
  | 'writing'
  | 'done'
  | 'failed'

export interface ReadingState {
  readonly status: ReadingStatus
  /** 카드보다 먼저 하는 말. 아직 안 왔거나 없는 리딩이면 빈 문자열. */
  readonly opening: string
  /** 다 온 카드만 채워진다. */
  readonly cards: ReadonlyArray<CardReading | null>
  /** 쓰는 중인 글. index === 카드 수면 답이다. */
  readonly typing: { readonly index: number; readonly text: string } | null
  readonly answer: TableAnswer | null
  readonly problem: DealProblem | null
  readonly refund: RefundState | null
}

export interface ReplyTurn {
  readonly said: string
  readonly status: 'sending' | 'done' | 'failed'
  readonly answer: string
  /** 왜 못 보냈는지. 도움 안내(care)로 간 것이면 null — 화면은 아무 말도 하지 않는다. */
  readonly problem: DealProblem | null
  readonly refund: RefundState | null
  /** 서버의 답을 아예 못 받았다. 같은 말을 다시 보내면 같은 요청 이름(replyKey)이라 두 번 쓰이지 않는다. */
  readonly lost: boolean
  /** 서버가 실패라고 답한 횟수만큼 늘어난다 → 그때마다 새 요청 이름. */
  readonly attempt: number
}

/** 도장을 찍은 페이지. */
export interface Kept {
  /** 다시 볼 날(YYYY-MM-DD). 안 정했으면 null. */
  readonly on: string | null
  /** "무엇을 보면 맞았다고 할까요?" 에 적은 말. 달력 메모에만 들어간다. */
  readonly line: string
}

export interface TableState {
  readonly step: TableStep
  readonly question: string
  /** 한 번에 두 가지를 물었을 때의 둘. */
  readonly split: readonly [string, string] | null
  /** 리더가 쓰는 언어 — 화면 언어가 아니라 질문을 쓴 언어를 따른다(chatReplyLang). */
  readonly readerLang: TableLang
  readonly askBack: AskBack | null
  readonly told: AskAnswer | null
  readonly count: TableCount
  readonly seats: readonly Seat[]
  readonly deck: DeckShape
  readonly picks: readonly number[]
  /** 바꾸려고 고른 자리. 다음 CHOOSE 가 이 자리의 카드를 바꾼다. */
  readonly swap: number | null
  readonly dealProblem: DealProblem | null
  readonly drawn: readonly DrawnCard[] | null
  readonly drawKey: string | null
  /** 서버가 카드를 뽑아 준 때. 다시 적히지 않는다 — 서버의 열쇠가 그때부터 여섯 시간만 산다. */
  readonly dealtAt: number | null
  /** 이 리딩 요청의 이름. 끊겨도 이 이름으로 다시 받는다. */
  readonly turnId: string | null
  /** 리딩을 청한 때. 서버가 아직 쓰고 있을 수 있는지를 여기서 셈한다. */
  readonly askedAt: number | null
  /** 청한 리딩을 끝내 못 받아 카드를 도로 덮었다. 다음 뒤집기는 다시 손님이 누른다. */
  readonly covered: boolean
  /** 앞면이 보이는 카드 수(왼쪽부터). */
  readonly turned: number
  /** 지금 보고 있는 카드. */
  readonly at: number
  /** 여는 말을 첫 카드 앞에서 들었는가. 못 들었으면 답 화면이 들려준다. */
  readonly openingHeard: boolean
  readonly reading: ReadingState
  readonly replies: readonly ReplyTurn[]
  /** 답 상자에 적다 만 글. 손대지 않았으면 null — 그때는 못 보낸 말이 상자에 돌아와 있다. */
  readonly draft: string | null
  /** 이 리딩이 저장되는 줄의 서버 id. */
  readonly readingId: string | null
  /** 그 줄에 저장이 되었는가. id 는 글보다 먼저 오므로 id 로는 알 수 없다. null 이면 아직 모른다. */
  readonly saved: boolean | null
  /** 도장을 찍기 전에는 null. */
  readonly kept: Kept | null
  /** care 에서 돌아갈 단계. */
  readonly careFrom: TableStep | null
  /** 어떤 도움이 먼저인가. care 가 아니면 null. */
  readonly careKind: CareKind | null
}

export type TableEvent =
  | { readonly type: 'ASK'; readonly question: string; readonly uiLang: TableLang }
  | { readonly type: 'FIRST_ONE'; readonly index: 0 | 1; readonly uiLang: TableLang }
  | { readonly type: 'TELL'; readonly answer: AskAnswer }
  | { readonly type: 'COUNT'; readonly count: TableCount }
  | { readonly type: 'DECK'; readonly shape: DeckShape }
  | { readonly type: 'CHOOSE'; readonly place: number }
  /** "Choose for me" — 남은 자리를 한 번에. */
  | { readonly type: 'CHOOSE_REST'; readonly places: readonly number[] }
  /** 놓은 카드 하나를 바꾸려고 고른다. null 이면 그만둔다. */
  | { readonly type: 'SWAP'; readonly index: number | null }
  | { readonly type: 'PUT_BACK' }
  | { readonly type: 'PLACED'; readonly signedIn: boolean }
  | { readonly type: 'SIGNED_IN' }
  | {
      readonly type: 'DEALT'
      readonly cards: readonly DrawnCard[]
      readonly drawKey: string
      readonly at: number
    }
  | { readonly type: 'DEAL_FAILED'; readonly problem: DealProblem }
  | { readonly type: 'DEAL_AGAIN' }
  | { readonly type: 'TURN'; readonly turnId: string; readonly at: number }
  | { readonly type: 'STREAM'; readonly event: TableStreamEvent }
  | { readonly type: 'READING_FAILED'; readonly refund: RefundState; readonly problem: DealProblem }
  | { readonly type: 'TRY_AGAIN'; readonly turnId: string; readonly at: number }
  /** 다시 들어와 되찾아 봤는데 서버에 리딩이 없다. */
  | { readonly type: 'NOT_FOUND' }
  | { readonly type: 'NEXT' }
  /** 남은 카드를 한꺼번에 펼치고 답으로 간다. */
  | { readonly type: 'TO_ANSWER' }
  | { readonly type: 'LOOK_AT'; readonly card: number }
  | { readonly type: 'DRAFT'; readonly text: string }
  | { readonly type: 'REPLY'; readonly text: string }
  | { readonly type: 'REPLY_DONE'; readonly answer: string }
  | {
      readonly type: 'REPLY_FAILED'
      readonly refund: RefundState
      readonly problem: DealProblem | null
      readonly lost: boolean
    }
  | { readonly type: 'READING_ID'; readonly readingId: string }
  /** 저장해 본 결과. 못 했으면 null. */
  | { readonly type: 'SAVED'; readonly readingId: string | null }
  | { readonly type: 'KEEP' }
  | { readonly type: 'STAMP'; readonly on: string | null; readonly line: string }
  | { readonly type: 'CARE' }
  | { readonly type: 'BACK' }
  | { readonly type: 'RESTORE'; readonly state: TableState }
  | { readonly type: 'START_OVER' }

const NO_READING: ReadingState = {
  status: 'idle',
  opening: '',
  cards: [],
  typing: null,
  answer: null,
  problem: null,
  refund: null,
}

export const initialTable: TableState = {
  step: 'ask',
  question: '',
  split: null,
  readerLang: 'en',
  askBack: null,
  told: null,
  count: 3,
  seats: [],
  deck: 'stack',
  picks: [],
  swap: null,
  dealProblem: null,
  drawn: null,
  drawKey: null,
  dealtAt: null,
  turnId: null,
  askedAt: null,
  covered: false,
  turned: 0,
  at: 0,
  openingHeard: false,
  reading: NO_READING,
  replies: [],
  draft: null,
  readingId: null,
  saved: null,
  kept: null,
  careFrom: null,
  careKind: null,
}

/** 뒤집어 놓은 카드의 자리 수. 덱 전체다. */
export const DECK_PLACES = 78
const MIN_QUESTION = 3
/** 도장을 찍을 때 적는 한 줄. */
export const KEEP_LINE_MAX = 160

const oneLine = (s: string, max: number) => s.trim().replace(/\s+/g, ' ').slice(0, max)

const care = (state: TableState, careKind: CareKind): TableState => ({
  ...state,
  step: 'care',
  careFrom: state.step,
  careKind,
})

/** 지금까지 손으로 적은 것 전부. */
const typed = ({ question, told, replies }: TableState): string =>
  [question, told?.kind === 'own' ? told.text : '', replies.at(-1)?.said ?? ''].join('\n')

function askWith(state: TableState, question: string, uiLang: TableLang): TableState {
  const readerLang = chatReplyLang(question, uiLang).lang
  return {
    ...initialTable,
    count: state.count,
    step: 'askBack',
    question,
    readerLang,
    askBack: askBackFor(question),
    seats: seatsFor(question, state.count),
  }
}

const isFree = (p: number, picks: readonly number[]): boolean =>
  Number.isInteger(p) && p >= 0 && p < DECK_PLACES && !picks.includes(p)

function withPicks(state: TableState, places: readonly number[]): TableState {
  const { swap } = state
  if (swap !== null) {
    const other = places.find((p) => isFree(p, state.picks))
    if (other === undefined) return state
    return { ...state, swap: null, picks: state.picks.map((p, i) => (i === swap ? other : p)) }
  }
  const picks = [...state.picks]
  for (const p of places) if (picks.length < state.count && isFree(p, picks)) picks.push(p)
  return picks.length === state.picks.length ? state : { ...state, step: 'choose', picks }
}

const readingFor = (count: number): ReadingState => ({
  ...NO_READING,
  status: 'asked',
  cards: Array.from({ length: count }, () => null),
})

function onStream(state: TableState, event: TableStreamEvent): TableState {
  const { reading } = state
  if (reading.status !== 'asked' && reading.status !== 'writing') return state
  if (event.type === 'opening') {
    return { ...state, reading: { ...reading, status: 'writing', opening: event.text } }
  }
  if (event.type === 'typing') {
    return {
      ...state,
      reading: { ...reading, status: 'writing', typing: { index: event.index, text: event.text } },
    }
  }
  if (event.type === 'card') {
    if (event.index < 0 || event.index >= reading.cards.length) return state
    const cards = reading.cards.map((c, i) => (i === event.index ? event.card : c))
    return { ...state, reading: { ...reading, status: 'writing', cards, typing: null } }
  }
  const { cards, answer, degraded } = event.reading
  // 대체 문구는 리딩이 아니다. 실패로 다루고, 환불 여부는 서버 말을 들은 뒤(READING_FAILED) 정한다.
  if (degraded) return failReading(state, 'checking', 'error')
  if (cards.length !== reading.cards.length) return state
  const { opening } = answer
  return { ...state, reading: { ...reading, status: 'done', opening, cards, answer, typing: null } }
}

function failReading(state: TableState, refund: RefundState, problem: DealProblem): TableState {
  if (state.reading.status === 'idle' || state.reading.status === 'done') return state
  return {
    ...state,
    reading: { ...readingFor(state.count), status: 'failed', refund, problem },
  }
}

/**
 * 카드를 도로 덮는다. 저절로 다시 청하면 크레딧이 또 쓰일 수 있고, 같은 이름(turnId)으로 청하면 그 이름의
 * 환불은 이미 한 번 쓰여 두 번째에는 돌려받지 못한다. 그래서 값이 적힌 단추에서 새 이름으로 다시 시작한다.
 */
function coverCards(state: TableState): TableState {
  const care = state.step === 'care'
  return {
    ...state,
    step: care ? 'care' : 'turn',
    careFrom: care ? 'turn' : null,
    turnId: null,
    askedAt: null,
    covered: true,
    turned: 0,
    at: 0,
    openingHeard: false,
    reading: NO_READING,
    replies: [],
    draft: null,
    readingId: null,
    saved: null,
    kept: null,
  }
}

/** 이 카드의 글을 다 읽을 수 있는가. */
export const cardReady = (state: TableState, index: number): boolean =>
  Boolean(state.reading.cards[index])

/** 첫 카드를 뒤집은 다음(크레딧을 쓴 다음)부터 답으로 바로 갈 수 있다. */
export const canGoToAnswer = (state: TableState): boolean =>
  (state.step === 'turn' || state.step === 'read') &&
  state.turned > 0 &&
  state.reading.status !== 'failed'

/** 첫 카드의 말까지 다 온 화면을 떠난다. 여는 말은 그 앞에 서 있었다. */
const afterFirst = (state: TableState): TableState =>
  state.step === 'read' && state.at === 0 && cardReady(state, 0) && state.reading.opening !== ''
    ? { ...state, openingHeard: true }
    : state

function next(state: TableState): TableState {
  if (state.step !== 'read' || !cardReady(state, state.at)) return state
  // 앞의 카드를 다시 보고 있었으면 그다음 열린 카드로.
  if (state.at < state.turned - 1) return { ...state, at: state.at + 1 }
  if (state.turned < state.count) return { ...state, step: 'turn', at: state.turned }
  return { ...state, step: 'answer' }
}

function back(state: TableState): TableState {
  switch (state.step) {
    case 'care':
      return { ...state, step: state.careFrom ?? 'ask', careFrom: null, careKind: null }
    case 'split':
      return { ...state, step: 'ask', split: null }
    case 'askBack':
      return { ...state, step: 'ask' }
    case 'mix':
      return { ...state, step: 'askBack', told: null, deck: 'stack' }
    case 'choose':
      return { ...state, step: 'mix', picks: [], swap: null }
    case 'signIn':
      return { ...state, step: 'choose' }
    case 'read':
      return state.at > 0 ? { ...state, at: state.at - 1 } : state
    case 'answer':
      return { ...state, step: 'read', at: state.count - 1 }
    case 'keep':
      return { ...state, step: 'answer' }
    default:
      // deal · turn 부터는 카드가 정해졌다. 되돌아가 다시 뽑지 않는다.
      return state
  }
}

/** 휴대폰의 뒤로 단추가 할 일. 이 상 안에는 돌아갈 곳이 없으면 null — 그때는 앞의 페이지로 간다. */
export function backEvent(state: TableState): TableEvent | null {
  // 아직 덮인 카드에서는 방금 읽은 카드로.
  if (state.step === 'turn' && state.at > 0) return { type: 'LOOK_AT', card: state.at - 1 }
  return back(state) === state ? null : { type: 'BACK' }
}

export function tableReducer(state: TableState, event: TableEvent): TableState {
  switch (event.type) {
    case 'ASK': {
      if (state.step !== 'ask') return state
      const question = oneLine(event.question, LIMITS.question)
      const readerLang = chatReplyLang(event.question, event.uiLang).lang
      // 도움 안내는 그 사람이 쓴 말로 한다.
      const help = careFor(event.question)
      if (help) return care({ ...state, readerLang }, help)
      if (question.length < MIN_QUESTION) return state
      const split = twoQuestionsIn(question)
      if (split) return { ...state, step: 'split', question, split, readerLang }
      return askWith(state, question, event.uiLang)
    }
    case 'FIRST_ONE':
      if (state.step !== 'split' || !state.split) return state
      return askWith(state, justThisOne(state.question, event.index), event.uiLang)
    case 'TELL': {
      if (state.step !== 'askBack' || event.answer.askId !== state.askBack?.id) return state
      const { answer } = event
      if (answer.kind !== 'own') return { ...state, step: 'mix', told: answer }
      const help = careFor(answer.text)
      if (help) return care(state, help)
      const own = oneLine(answer.text, LIMITS.ownAnswer)
      const told: AskAnswer = own ? { ...answer, text: own } : { kind: 'skip', askId: answer.askId }
      return { ...state, step: 'mix', told }
    }
    case 'COUNT':
      if (state.step !== 'mix' && state.step !== 'choose') return state
      if (event.count === state.count) return state
      return {
        ...state,
        step: 'mix',
        count: event.count,
        seats: seatsFor(state.question, event.count),
        picks: [],
        swap: null,
      }
    case 'DECK':
      if (state.step !== 'mix' && state.step !== 'choose') return state
      return { ...state, deck: event.shape }
    case 'CHOOSE':
      if (state.step !== 'mix' && state.step !== 'choose') return state
      return withPicks(state, [event.place])
    case 'CHOOSE_REST':
      if (state.step !== 'mix' && state.step !== 'choose') return state
      return withPicks(state, event.places)
    case 'SWAP': {
      if (state.step !== 'choose' || event.index === state.swap) return state
      if (event.index !== null && state.picks[event.index] === undefined) return state
      return { ...state, swap: event.index }
    }
    case 'PUT_BACK':
      if (state.step !== 'choose' || state.picks.length === 0) return state
      return { ...state, picks: state.picks.slice(0, -1), swap: null }
    case 'PLACED':
      if (state.step !== 'choose' || state.picks.length !== state.count) return state
      return { ...state, step: event.signedIn ? 'deal' : 'signIn', swap: null, dealProblem: null }
    case 'SIGNED_IN':
      return state.step === 'signIn' ? { ...state, step: 'deal', dealProblem: null } : state
    case 'DEALT':
      if (state.step !== 'deal' || event.cards.length !== state.count) return state
      return {
        ...state,
        step: 'turn',
        drawn: event.cards,
        drawKey: event.drawKey,
        dealtAt: event.at,
        dealProblem: null,
      }
    case 'DEAL_FAILED':
      if (state.step !== 'deal') return state
      if (event.problem === 'signIn') return { ...state, step: 'signIn' }
      return { ...state, dealProblem: event.problem }
    case 'DEAL_AGAIN':
      return state.step === 'deal' && state.dealProblem ? { ...state, dealProblem: null } : state
    case 'TURN': {
      if (state.step !== 'turn' || state.turned >= state.count) return state
      const first = state.turned === 0
      return {
        ...state,
        step: 'read',
        at: state.turned,
        turned: state.turned + 1,
        turnId: first ? event.turnId : state.turnId,
        askedAt: first ? event.at : state.askedAt,
        covered: false,
        reading: first ? readingFor(state.count) : state.reading,
      }
    }
    case 'STREAM':
      return onStream(state, event.event)
    case 'READING_FAILED': {
      // 대체 문구로 이미 실패 표시가 됐어도, 환불 확인은 나중에 온다.
      if (state.reading.status === 'failed') {
        if (state.reading.refund !== 'checking') return state
        return { ...state, reading: { ...state.reading, refund: event.refund } }
      }
      return failReading(state, event.refund, event.problem)
    }
    case 'TRY_AGAIN':
      if (state.reading.status !== 'failed') return state
      return {
        ...state,
        turnId: event.turnId,
        askedAt: event.at,
        // 새로 받는 리딩은 여는 말도 새것이다.
        openingHeard: false,
        reading: readingFor(state.count),
      }
    case 'NOT_FOUND':
      return state.reading.status === 'asked' ? coverCards(state) : state
    case 'NEXT':
      return next(afterFirst(state))
    case 'TO_ANSWER':
      if (!canGoToAnswer(state)) return state
      return { ...afterFirst(state), step: 'answer', turned: state.count, at: state.count - 1 }
    case 'LOOK_AT':
      if (state.step !== 'read' && state.step !== 'answer' && state.step !== 'turn') return state
      if (event.card < 0 || event.card >= state.turned) return state
      return { ...state, step: 'read', at: event.card }
    case 'DRAFT':
      if (state.step !== 'answer' || event.text === state.draft) return state
      if (state.replies.some((r) => r.status === 'sending')) return state
      return { ...state, draft: event.text.slice(0, LIMITS.reply) }
    case 'REPLY': {
      if (state.step !== 'answer' || state.reading.status !== 'done') return state
      if (state.replies.some((r) => r.status === 'sending')) return state
      const help = careFor(event.text)
      if (help) return care({ ...state, draft: null }, help)
      const said = oneLine(event.text, LIMITS.reply)
      if (!said) return state
      const done = state.replies.filter((r) => r.status === 'done')
      const failed = state.replies.find((r) => r.status === 'failed')
      const sameAgain = failed?.lost && failed.said === said
      const reply: ReplyTurn = {
        said,
        status: 'sending',
        answer: '',
        problem: null,
        refund: null,
        lost: false,
        attempt: !failed ? 0 : sameAgain ? failed.attempt : failed.attempt + 1,
      }
      return { ...state, draft: null, replies: [...done, reply] }
    }
    case 'REPLY_DONE':
    case 'REPLY_FAILED':
      return {
        ...state,
        replies: state.replies.map((r) => {
          if (r.status !== 'sending') return r
          return event.type === 'REPLY_DONE'
            ? { ...r, status: 'done', answer: event.answer }
            : {
                ...r,
                status: 'failed',
                problem: event.problem,
                refund: event.refund,
                lost: event.lost,
              }
        }),
      }
    case 'READING_ID':
      return event.readingId === state.readingId ? state : { ...state, readingId: event.readingId }
    case 'SAVED': {
      const { readingId } = event
      return { ...state, readingId: readingId ?? state.readingId, saved: readingId !== null }
    }
    case 'KEEP':
      if (state.step !== 'answer' || state.reading.status !== 'done') return state
      return { ...state, step: 'keep' }
    case 'STAMP': {
      if (state.step !== 'keep' || state.kept) return state
      const help = careFor(event.line)
      if (help) return care(state, help)
      return { ...state, kept: { on: event.on, line: oneLine(event.line, KEEP_LINE_MAX) } }
    }
    case 'CARE':
      // 화면의 확인을 지나갔는데 서버가 멈춘 말이다. 어느 쪽인지 모르면 더 급한 쪽으로.
      return state.step === 'care' ? state : care(state, careFor(typed(state)) ?? 'self')
    case 'BACK':
      return back(state)
    case 'RESTORE':
      return state.step === 'ask' ? event.state : state
    case 'START_OVER':
      return initialTable
  }
}

// ── 화면이 묻는 것들 ───────────────────────────────────────────────────────────

/** 이 리딩의 값. 버튼에는 언제나 이 숫자를 적는다. */
export const costOf = (count: number): number => tarotCreditCostFor(count)

/** 다음 카드가 놓일 자리: 바꾸는 중이면 그 자리, 아니면 첫 빈자리. 다 찼으면 null. */
export function nextSeat(state: TableState): number | null {
  if (state.step !== 'mix' && state.step !== 'choose') return null
  if (state.swap !== null) return state.swap
  return state.picks.length < state.count ? state.picks.length : null
}

/** 지금 보고 있는 것을 리더가 아직 쓰고 있는가 → "Let me look at this one." */
export function isWaiting(state: TableState): boolean {
  const { status } = state.reading
  if (status !== 'asked' && status !== 'writing') return false
  if (state.step === 'read') return !cardReady(state, state.at)
  return state.step === 'answer'
}

/**
 * 지금 보내는 답의 요청 이름(x-idempotency-key). 상태만으로 정해지므로 새로고침한 뒤에도 같다 — 답을 못 받은
 * 말을 그대로 다시 보내면 크레딧이 두 번 쓰이지 않는다. 서버가 실패라고 답했으면 attempt 가 늘어 새 이름이 된다.
 */
export function replyKey(state: TableState): string {
  const nth = state.replies.filter((r) => r.status === 'done').length
  return `${state.turnId}:reply:${nth}:${state.replies.at(-1)?.attempt ?? 0}`
}
