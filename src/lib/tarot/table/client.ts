// src/lib/tarot/table/client.ts
//
// TableApi 의 진짜 구현 — 예전 주소와 예전 본문 그대로에 "table" 필드만 얹는다.
// 크레딧에 대해 화면이 하는 말은 여기서 정해진다: 서버가 환불을 확인해 준 경우만 'back'.

import { chatReplyLang } from '@/i18n/localeSwitch'
import { apiFetch } from '@/lib/api'
import { logger } from '@/lib/logger'
import { getCardImagePath } from '@/lib/tarot/tarot.types'
import type { RefundState, DealProblem } from './machine'
import {
  TABLE_CATEGORY,
  TABLE_SPREADS,
  type ReadListener,
  type ReadRequest,
  type ReadResult,
  type ReplyRequest,
  type SaveRequest,
  type TableApi,
} from './api'
import { toTableBody, type TableReplyBody } from './request'
import { seatsFor } from './seats'
import { createReadingParser, createSseDecoder, parseTableReading } from './stream'
import type { DrawnCard, TableCount, TableReading } from './types'

// 예전 화면과 같은 참을성(1분). 서버는 끊긴 뒤에도 끝까지 쓰고, 그것이 리딩 하나에 걸리는 시간이다.
const RECOVER_TRIES = 30
const RECOVER_WAIT_MS = 2000
/** followup 라우트는 지난 말을 20줄까지, 본문을 64KB 까지만 받는다. 넘으면 요청이 통째로 거절된다. */
const HISTORY_PAIRS = 10
const REPLY_BYTES = 60 * 1024

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  apiFetch(url, {
    method: 'POST',
    // 로그인 · 크레딧 안내는 테이블이 직접 한다. 예전 전역 창을 겹쳐 띄우지 않는다.
    suppressAuthModal: true,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })

function problemOf(status: number): DealProblem {
  if (status === 401) return 'signIn'
  if (status === 402) return 'credits'
  return status === 409 || status === 429 ? 'busy' : 'error'
}

async function recover(turnId: string, count: TableCount): Promise<TableReading | null> {
  for (let i = 0; i < RECOVER_TRIES; i++) {
    if (i > 0) await pause(RECOVER_WAIT_MS)
    try {
      const res = await apiFetch(
        `/api/tarot/interpret-stream/result?turnId=${encodeURIComponent(turnId)}`,
        { suppressAuthModal: true }
      )
      if (res.status === 401) return null
      const data = (await res.json()) as { ready?: boolean; content?: string }
      const reading = data.ready && data.content ? parseTableReading(data.content, count) : null
      if (reading) return reading
    } catch {
      // 연결이 흔들린다 — 다음 번에
    }
  }
  return null
}

async function readStream(req: ReadRequest, on: ReadListener): Promise<ReadResult> {
  const spread = TABLE_SPREADS[req.count]
  const res = await post('/api/tarot/interpret-stream', {
    categoryId: TABLE_CATEGORY,
    spreadId: spread.id,
    spreadTitle: spread.title[req.uiLang],
    cards: req.cards.map(({ card, isReversed }) => {
      const side = isReversed ? card.reversed : card.upright
      return {
        name: card.name,
        nameKo: card.nameKo,
        isReversed,
        keywords: side.keywords,
        keywordsKo: side.keywordsKo,
      }
    }),
    userQuestion: req.question,
    language: req.uiLang,
    drawNonce: req.drawKey,
    turnId: req.turnId,
    table: toTableBody(req.told),
  })
  // 스트림이 열리기 전의 거절은 모두 차감 전이다. 500 만은 알 수 없다.
  if (!res.ok || !res.body) {
    const refund: RefundState = res.status < 500 ? 'notCharged' : 'checking'
    return { kind: 'failed', refund, problem: problemOf(res.status) }
  }
  if (res.headers.get('X-Tarot-Safety') === '1') return { kind: 'care' }
  const readingId = res.headers.get('x-reading-id')
  if (readingId) on.readingId(readingId)

  const parser = createReadingParser(req.count)
  const decode = createSseDecoder()
  const reader = res.body.getReader()
  const bytes = new TextDecoder()
  let refunded: boolean | undefined
  for (;;) {
    const { done, value } = await reader.read()
    for (const message of decode(done ? bytes.decode() : bytes.decode(value, { stream: true }))) {
      if (message.refunded !== undefined) refunded = message.refunded
      if (message.content) parser.push(message.content).forEach((event) => on.event(event))
    }
    if (done) break
  }
  const reading = parser.end()
  if (reading && !reading.degraded) {
    on.event({ type: 'done', reading })
    return { kind: 'done' }
  }
  return { kind: 'failed', refund: refunded ? 'back' : 'checking', problem: 'error' }
}

function replyBody(req: ReplyRequest) {
  const { answer } = req
  const table: TableReplyBody = {
    ...toTableBody(req.told),
    texts: req.texts,
    advice: answer.advice,
    ask: answer.ask,
  }
  const body = {
    readingId: req.readingId ?? undefined,
    spreadTitle: TABLE_SPREADS[req.count].title[req.uiLang],
    originalQuestion: req.question,
    overallMessage: [answer.headline, answer.overall, req.closing]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 4000),
    cards: req.cards.map(({ card, isReversed }, i) => ({
      position: req.seats[i].name.en,
      positionKo: req.seats[i].name.ko,
      name: card.name,
      nameKo: card.nameKo,
      isReversed,
    })),
    history: req.before.slice(-HISTORY_PAIRS).flatMap((x) => [
      { role: 'user', content: x.said },
      { role: 'assistant', content: x.answer.slice(0, 2000) },
    ]),
    question: req.said,
    language: req.uiLang,
    table,
  }
  // 한글은 한 글자가 3바이트라 긴 대화는 한도를 넘을 수 있다 — 오래된 말부터 덜어 낸다.
  const bytes = () => new TextEncoder().encode(JSON.stringify(body)).length
  while (body.history.length > 0 && bytes() > REPLY_BYTES) body.history.splice(0, 2)
  return body
}

/** 공유 링크는 저장된 글의 첫 문장을 한 줄로 쓴다. 마침표가 없는 제목은 다음 문단과 한 문장이 되어 버린다. */
const asSentence = (line: string): string =>
  !line || /[.!?…。]["'”’)]?$/.test(line) ? line : `${line}.`

/** 예전 저장 요청 그대로. 화면에서 읽은 것을 남기고, 되묻는 질문의 답은 넣지 않는다. */
function saveBody(req: SaveRequest) {
  const { answer, cards } = req.reading
  // 자리 이름은 리더가 옮겨 적은 것 말고 정해진 것으로 — 서버가 먼저 남긴 기록과 언제나 같다.
  const lang = chatReplyLang(req.question, req.uiLang).lang
  const seats = seatsFor(req.question, req.count).map((seat) => seat.name[lang])
  const texts = cards.map((card) => card.interpretation)
  // "Not quite" 를 눌렀으면(그때만 마무리가 ifNot 이다) 첫 카드에 이어진 말까지.
  const saidNo = answer.ifNot !== '' && req.closing === answer.ifNot
  if (saidNo && cards[0].notQuite) texts[0] += `\n\n${cards[0].notQuite}`
  return {
    readingId: req.readingId ?? undefined,
    question: req.question,
    spreadId: TABLE_SPREADS[req.count].id,
    spreadTitle: TABLE_SPREADS[req.count].title[req.uiLang],
    cards: req.cards.map(({ card, isReversed }, i) => ({
      cardId: String(card.id),
      name: card.name,
      image: getCardImagePath(card.id),
      isReversed,
      position: seats[i],
    })),
    overallMessage: [asSentence(answer.headline), answer.overall, req.closing]
      .filter(Boolean)
      .join('\n\n'),
    cardInsights: req.cards.map(({ card, isReversed }, i) => ({
      position: seats[i],
      card_name: card.name,
      is_reversed: isReversed,
      interpretation: texts[i],
    })),
    guidance: [answer.advice, answer.ask].filter(Boolean).join('\n\n'),
    source: 'standalone',
    locale: req.uiLang,
  }
}

export const tableApi: TableApi = {
  async deal({ question, count }) {
    try {
      const res = await post('/api/tarot', {
        categoryId: TABLE_CATEGORY,
        spreadId: TABLE_SPREADS[count].id,
        cardCount: count,
        userTopic: question,
      })
      if (!res.ok) return { ok: false, problem: problemOf(res.status) }
      const data = (await res.json()) as { drawnCards?: DrawnCard[]; drawNonce?: string }
      if (data.drawnCards?.length !== count || !data.drawNonce) {
        return { ok: false, problem: 'error' }
      }
      return { ok: true, cards: data.drawnCards, drawKey: data.drawNonce }
    } catch (error) {
      logger.warn('[tarot-table] deal failed', { error: String(error) })
      return { ok: false, problem: 'error' }
    }
  },

  async read(req, on) {
    try {
      return await readStream(req, on)
    } catch (error) {
      logger.warn('[tarot-table] reading interrupted', { error: String(error) })
    }
    // 연결만 끊겼을 수 있다. 서버는 끝까지 쓰므로 다 쓴 것을 받아 본다.
    const reading = await recover(req.turnId, req.count)
    if (!reading) return { kind: 'failed', refund: 'checking', problem: 'error' }
    on.event({ type: 'done', reading })
    return { kind: 'done' }
  },

  recover,

  async reply(req, key) {
    try {
      const res = await post('/api/tarot/followup', replyBody(req), { 'x-idempotency-key': key })
      if (res.headers.get('X-Tarot-Safety') === '1') return { kind: 'care' }
      const data = (await res.json().catch(() => ({}))) as { answer?: string; refunded?: boolean }
      if (res.ok && data.answer) return { kind: 'done', answer: data.answer }
      // 4xx 는 모두 차감 전이다. 그 밖에는 서버가 돌려줬다고 한 것만 돌려준 것이다.
      const refused = res.status >= 400 && res.status < 500
      const refund = data.refunded ? 'back' : refused ? 'notCharged' : 'checking'
      return { kind: 'failed', refund, problem: problemOf(res.status), lost: false }
    } catch (error) {
      logger.warn('[tarot-table] reply failed', { error: String(error) })
      return { kind: 'failed', refund: 'checking', problem: 'error', lost: true }
    }
  },

  async save(req) {
    try {
      const res = await post('/api/tarot/save', saveBody(req))
      if (!res.ok) return null
      const saved = (await res.json()) as { readingId?: string; data?: { readingId?: string } }
      return saved.readingId ?? saved.data?.readingId ?? req.readingId
    } catch (error) {
      logger.warn('[tarot-table] save failed', { error: String(error) })
      return null
    }
  },
}
