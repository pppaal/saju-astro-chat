// 소셜 에이전트 SSE 클라이언트.
//
// 턴 라우트(messages / continue)는 POST 라서 EventSource 를 쓸 수 없다. fetch 로 POST 하고
// ReadableStream 리더로 본문을 읽어 SSE 프레임(`id:` / `event:` / `data:` + 빈 줄)을 나눈다.
// 스트림이 열리기 전의 실패(검증·404·409 busy·503 budget_off 등)는 JSON 으로 오므로,
// 그 경우는 `error` 이벤트 하나로 바꿔 같은 콜백으로 넘긴다.

import type { AgentErrorCode, AgentSseEvent } from '@/lib/social/agent/contract'
import { errorMessageKo, isAgentErrorCode, parseApiError, readJson } from './labels'

export type AgentSseEventWithId = AgentSseEvent & { id: string | null }

const EVENT_NAMES = new Set<AgentSseEvent['event']>([
  'turn_started',
  'step_started',
  'assistant_text',
  'tool_call',
  'tool_result',
  'confirm_card',
  'cost',
  'notice',
  'error',
  'deadline',
  'done',
])

function isEventName(name: string): name is AgentSseEvent['event'] {
  return EVENT_NAMES.has(name as AgentSseEvent['event'])
}

/**
 * 버퍼에서 완성된 SSE 프레임을 꺼낸다(순수 함수). 마지막의 덜 온 프레임은 `rest` 로 돌려준다.
 * - `:` 로 시작하는 줄은 주석(하트비트 `: ping`)이라 버린다.
 * - `data:` 가 여러 줄이면 줄바꿈으로 잇는다.
 * - 모르는 이벤트 이름이나 JSON 이 아닌 data 는 버린다(앞으로 이벤트가 늘어도 깨지지 않게).
 */
export function parseSseChunk(buffer: string): { events: AgentSseEventWithId[]; rest: string } {
  // CRLF → LF. 끝에 걸린 '\r' 은 다음 청크의 '\n' 과 짝일 수 있어 남겨 둔다.
  const trailingCr = buffer.endsWith('\r')
  const body = (trailingCr ? buffer.slice(0, -1) : buffer)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
  const blocks = body.split('\n\n')
  const restBlock = blocks.pop() ?? ''
  const rest = trailingCr ? `${restBlock}\r` : restBlock

  const events: AgentSseEventWithId[] = []
  for (const block of blocks) {
    let id: string | null = null
    let name = 'message'
    const dataLines: string[] = []
    for (const line of block.split('\n')) {
      if (line === '' || line.startsWith(':')) continue
      const colon = line.indexOf(':')
      const field = colon === -1 ? line : line.slice(0, colon)
      let value = colon === -1 ? '' : line.slice(colon + 1)
      if (value.startsWith(' ')) value = value.slice(1)
      if (field === 'id') id = value
      else if (field === 'event') name = value
      else if (field === 'data') dataLines.push(value)
    }
    if (dataLines.length === 0 || !isEventName(name)) continue
    let data: unknown
    try {
      data = JSON.parse(dataLines.join('\n'))
    } catch {
      continue
    }
    if (!data || typeof data !== 'object') continue
    events.push({ event: name, data, id } as AgentSseEventWithId)
  }
  return { events, rest }
}

export interface StreamTurnResult {
  /** HTTP 상태 (네트워크 실패면 0) */
  status: number
  /** SSE 스트림이 열렸는지 */
  streamed: boolean
  /** `done` 이벤트를 받았는지 — 못 받았으면 연결이 끊긴 것 */
  gotDone: boolean
  /** 스트림 전 JSON 오류의 원래 코드 (AgentErrorCode 밖의 코드일 수도 있다) */
  preStreamCode: string | null
  /** 사용자가(페이지 이탈 등) 읽기를 중단했는지 */
  aborted: boolean
}

interface ResponseLike {
  ok: boolean
  status: number
  headers?: { get(name: string): string | null } | null
  body?: { getReader(): ReadableStreamDefaultReader<Uint8Array> } | null
  json: () => Promise<unknown>
}

function preStreamError(code: string, messageKo: string, retryable: boolean): AgentSseEventWithId {
  const typed: AgentErrorCode = isAgentErrorCode(code) ? code : 'internal'
  return {
    event: 'error',
    id: null,
    data: { turnId: null, code: typed, messageKo, retryable },
  }
}

const RETRYABLE_PRE_STREAM = new Set(['busy', 'redis_unavailable', 'rate_limited', 'unavailable'])

/**
 * 턴을 시작(또는 이어서 진행)하고 이벤트를 하나씩 onEvent 로 넘긴다.
 * 서버는 클라이언트가 떠나도 턴을 끝까지 돌리고 저장한다 — signal 은 읽기만 멈춘다.
 */
export async function streamAgentTurn(
  url: string,
  body: unknown,
  onEvent: (event: AgentSseEventWithId) => void,
  signal?: AbortSignal
): Promise<StreamTurnResult> {
  let res: ResponseLike
  try {
    res = (await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify(body ?? {}),
      cache: 'no-store',
      signal,
    })) as unknown as ResponseLike
  } catch (error) {
    const aborted = signal?.aborted === true || (error as Error)?.name === 'AbortError'
    if (!aborted) onEvent(preStreamError('network', errorMessageKo('network'), true))
    return { status: 0, streamed: false, gotDone: false, preStreamCode: 'network', aborted }
  }

  const contentType = (res.headers?.get?.('content-type') ?? '').toLowerCase()
  const isSse = contentType.includes('text/event-stream')

  if (!res.ok || !isSse || !res.body) {
    const json = await readJson(res)
    const parsed = parseApiError(json, res.ok ? 500 : res.status)
    onEvent(preStreamError(parsed.code, parsed.messageKo, RETRYABLE_PRE_STREAM.has(parsed.code)))
    return {
      status: res.status,
      streamed: false,
      gotDone: false,
      preStreamCode: parsed.code,
      aborted: false,
    }
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let gotDone = false
  let aborted = false
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (value) buffer += decoder.decode(value, { stream: true })
      if (done) buffer += decoder.decode()
      const parsed = parseSseChunk(done ? `${buffer}\n\n` : buffer)
      buffer = parsed.rest
      for (const ev of parsed.events) {
        if (ev.event === 'done') gotDone = true
        onEvent(ev)
      }
      if (done) break
    }
  } catch (error) {
    aborted = signal?.aborted === true || (error as Error)?.name === 'AbortError'
  } finally {
    try {
      reader.releaseLock()
    } catch {
      /* 이미 풀림 */
    }
  }
  return { status: res.status, streamed: true, gotDone, preStreamCode: null, aborted }
}
