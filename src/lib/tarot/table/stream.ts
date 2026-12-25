// src/lib/tarot/table/stream.ts
//
// 흘러오는 리딩 JSON → "n번째 카드를 읽을 수 있다" 같은 사건.
//
// 순서는 여는 말(답) · 카드 1 · 카드 2 · 카드 3 · 모아 본 말이다:
//   { "opening", "cards": [{ "position", "interpretation", "looks" }, …], "overall", "ask", "hook" }
// position · interpretation · overall · hook 는 예전 이름 그대로라 저장 · 재생 · 예전 화면이 바뀌지 않고,
// 예전 리딩과 서버의 대체 문구(overall 먼저, 새 필드 없음)도 이 파서로 열린다.

import {
  extractOpening,
  extractPartialCardTexts,
  extractPartialHook,
  extractPartialOverall,
} from '@/lib/tarot/partialJsonParse'
import { curly } from './quotes'
import type { CardReading, Look, TableAnswer, TableReading } from './types'

export type TableStreamEvent =
  /** 카드보다 먼저 하는 말이 다 왔다. 있으면 한 번, 언제나 첫 카드보다 앞에. */
  | { readonly type: 'opening'; readonly text: string }
  /** 이 카드의 글이 지금 여기까지 왔다. index === 카드 수면 답(overall)을 쓰는 중이다. */
  | { readonly type: 'typing'; readonly index: number; readonly text: string }
  /** 카드 하나가 끝까지 왔다. 카드마다 한 번, 순서대로. */
  | { readonly type: 'card'; readonly index: number; readonly card: CardReading }
  /** 전부 왔다. */
  | { readonly type: 'done'; readonly reading: TableReading }

type Json = Record<string, unknown>

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string => (typeof v === 'string' ? curly(v.trim()) : '')

function parseObject(raw: string): Json | null {
  try {
    const v: unknown = JSON.parse(raw)
    return isObject(v) ? v : null
  } catch {
    return null
  }
}

/** "cards" 배열에서 닫힌 객체만 차례로 잘라낸다. 문자열 안의 괄호는 세지 않는다. */
function closedCards(buffer: string): string[] {
  const key = buffer.indexOf('"cards"')
  const open = key < 0 ? -1 : buffer.indexOf('[', key)
  if (open < 0) return []
  const out: string[] = []
  let depth = 0
  let start = -1
  let inString = false
  for (let i = open + 1; i < buffer.length; i++) {
    const ch = buffer[i]
    if (inString) {
      if (ch === '\\') i++
      else if (ch === '"') inString = false
    } else if (ch === '"') inString = true
    else if (ch === '{' || ch === '[') {
      if (depth === 0) start = i
      depth++
    } else if (ch === '}' || ch === ']') {
      if (depth === 0) break // 배열이 닫혔다
      depth--
      if (depth === 0) out.push(buffer.slice(start, i + 1))
    }
  }
  return out
}

const plain = (s: string): string => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')

/**
 * 리더가 본문에서 옮겨 적은 말을 본문에 있는 그대로로. 따옴표 모양 · 대소문자 · 끝 마침표만 달라도 화면이
 * 그 자리를 찾지 못하기 때문이다. 아예 없는 말이면 그대로 두고, 화면이 표시를 버린다.
 */
function wordsIn(body: string, words: string): string {
  if (body.includes(words)) return words
  for (const w of [words, words.replace(/[\s.,!?…]+$/, '')]) {
    const at = w ? plain(body).indexOf(plain(w)) : -1
    if (at >= 0) return body.slice(at, at + w.length)
  }
  return words
}

/** 그림을 가리키는 말들. 본문에 있는 것이 앞에 온다 — 카드가 열릴 때 그 자리부터 그려진다. */
function looksIn(raw: unknown, body: string): Look[] {
  if (!Array.isArray(raw)) return []
  const looks = raw
    .filter(isObject)
    .map((l) => ({ spot: text(l.spot), words: wordsIn(body, text(l.words)) }))
    .filter((l) => l.spot !== '')
    .slice(0, 3)
  const said = ({ words }: Look) => body.includes(words)
  return [...looks.filter(said), ...looks.filter((l) => !said(l))]
}

function toCard(raw: Json | null, salvaged: string): CardReading {
  const interpretation = text(raw?.interpretation) || text(salvaged)
  return {
    position: text(raw?.position),
    looks: looksIn(raw?.looks, interpretation),
    interpretation,
  }
}

function toAnswer(raw: Json): TableAnswer {
  return {
    opening: text(raw.opening),
    overall: text(raw.overall),
    ask: text(raw.ask),
    hook: text(raw.hook),
  }
}

/** 가장 바깥 객체. 길이 제한에 걸려 끝이 잘렸으면 닫는 기호를 붙여 본다. */
function outerObject(full: string): Json | null {
  const from = full.indexOf('{')
  if (from < 0) return null
  const body = full.slice(from)
  const whole = parseObject(body.slice(0, body.lastIndexOf('}') + 1))
  if (whole) return whole
  const cutOff = body.trimEnd().replace(/,$/, '')
  for (const tail of ['}', '"}', ']}', '"]}']) {
    const mended = parseObject(cutOff + tail)
    if (mended) return mended
  }
  return null
}

/** 완성본(또는 저장본) 전체를 읽는다. 카드 수가 맞지 않거나 답이 비면 null. */
export function parseTableReading(full: string, cardCount: number): TableReading | null {
  const raw = outerObject(full)
  const salvagedTexts = raw ? [] : extractPartialCardTexts(full)
  const cards = raw
    ? (Array.isArray(raw.cards) ? raw.cards : []).map((c) => toCard(isObject(c) ? c : null, ''))
    : closedCards(full).map((c, i) => toCard(parseObject(c), salvagedTexts[i] ?? ''))
  // JSON 이 깨졌어도 카드와 답이 다 왔으면 살린다 — 이미 값을 치른 리딩이다.
  const answer = toAnswer(
    raw ?? {
      opening: extractOpening(full),
      overall: extractPartialOverall(full),
      hook: extractPartialHook(full),
    }
  )
  if (cards.length !== cardCount || cards.some((c) => !c.interpretation) || !answer.overall) {
    return null
  }
  return { cards, answer, degraded: raw?.degraded === true }
}

export interface ReadingParser {
  /** 서버가 보낸 조각 하나(SSE content 한 개). 새로 생긴 사건만 돌려준다. */
  push(chunk: string): TableStreamEvent[]
  /** 스트림이 끝났다. 읽을 수 있는 리딩이 없으면 null — 실패로 다룬다. */
  end(): TableReading | null
}

export function createReadingParser(cardCount: number): ReadingParser {
  let buffer = ''
  let opened = false
  let sent = 0
  let lastTyping = ''
  let finished: TableReading | null = null

  const finish = (reading: TableReading): TableStreamEvent[] => {
    const events: TableStreamEvent[] = []
    for (; sent < cardCount; sent++) {
      events.push({ type: 'card', index: sent, card: reading.cards[sent] })
    }
    finished = reading
    return [...events, { type: 'done', reading }]
  }

  return {
    push(chunk) {
      if (!chunk || finished) return []
      // 서버는 쓸 수 없는 글을 이미 흘려보낸 뒤에 대체 문구를 한 덩어리로 덧붙일 수 있다.
      if (buffer && chunk.includes('"degraded"') && parseObject(chunk)?.degraded === true) {
        buffer = ''
        sent = 0
      }
      buffer += chunk
      const events: TableStreamEvent[] = []
      const opening = opened || sent > 0 ? '' : text(extractOpening(buffer))
      if (opening) {
        opened = true
        events.push({ type: 'opening', text: opening })
      }
      const closed = closedCards(buffer)
      const texts = extractPartialCardTexts(buffer)
      for (; sent < Math.min(closed.length, cardCount); sent++) {
        const card = toCard(parseObject(closed[sent]), texts[sent] ?? '')
        events.push({ type: 'card', index: sent, card })
      }
      const typing = sent < cardCount ? texts[sent] : extractPartialOverall(buffer)
      const mark = `${sent}:${typing ?? ''}`
      if (typing && mark !== lastTyping) {
        lastTyping = mark
        events.push({ type: 'typing', index: sent, text: curly(typing) })
      }
      if (sent >= cardCount && /\}\s*(?:```)?\s*$/.test(buffer)) {
        const reading = parseObject(buffer.slice(buffer.indexOf('{'), buffer.lastIndexOf('}') + 1))
          ? parseTableReading(buffer, cardCount)
          : null
        if (reading) events.push(...finish(reading))
      }
      return events
    },
    end() {
      finished ??= parseTableReading(buffer, cardCount)
      return finished
    },
  }
}

// ── SSE ──────────────────────────────────────────────────────────────────────

export interface SseMessage {
  readonly content?: string
  /** 서버가 도중에 멈췄다. */
  readonly error?: string
  /** 환불이 실제로 끝났는지. 테이블 요청에만 온다 — 없으면 "돌려드렸다"고 말하지 않는다. */
  readonly refunded?: boolean
}

/** 바이트 조각이 줄 중간에서 끊겨도 되는 SSE 해독기. */
export function createSseDecoder(): (chunk: string) => SseMessage[] {
  let rest = ''
  return (chunk) => {
    const lines = (rest + chunk).split('\n')
    rest = lines.pop() ?? ''
    const out: SseMessage[] = []
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const data = parseObject(line.slice(6))
      if (!data) continue // [DONE] 이거나 깨진 줄
      if (typeof data.content === 'string' && data.content) out.push({ content: data.content })
      if (typeof data.error === 'string') out.push({ error: data.error })
      if (typeof data.refunded === 'boolean') out.push({ refunded: data.refunded })
    }
    return out
  }
}
