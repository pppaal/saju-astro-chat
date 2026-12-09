// src/lib/social/agent/sse.ts
//
// 소셜 에이전트 SSE — 우리 이벤트(§4.3)를 `id / event / data` 프레임으로 보낸다.
// 15초마다 `: ping` 하트비트. 클라이언트가 떠나도 루프는 계속 돌며 저장하고, 스트림 쓰기만 멈춘다
// (enqueue 는 전부 try/catch). 모델 토큰은 스트리밍하지 않는다 — 진행은 단계·도구 이벤트로.

import type { AgentSseEvent } from './contract'

export const SSE_HEADERS: Record<string, string> = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
}

export const HEARTBEAT_MS = 15_000

export type EmitFn = (e: AgentSseEvent) => void

/** 한 이벤트 프레임. data 는 한 줄 JSON (JSON.stringify 는 줄바꿈을 이스케이프한다). */
export function formatSseEvent(seq: number, e: AgentSseEvent): string {
  return `id: ${seq}\nevent: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`
}

/**
 * run(emit) 을 스트림 안에서 돌린다. run 이 끝나면(성공·예외 모두) 스트림을 닫는다.
 * run 은 스스로 모든 예외를 처리해야 한다 — 여기서 잡힌 예외는 로그 없이 닫기만 한다.
 */
export function createAgentSseResponse(
  run: (emit: EmitFn) => Promise<void>,
  opts: { heartbeatMs?: number } = {}
): Response {
  const encoder = new TextEncoder()
  let closed = false
  let seq = 0
  let timer: ReturnType<typeof setInterval> | null = null

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (text: string) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(text))
        } catch {
          closed = true
        }
      }
      const emit: EmitFn = (e) => {
        seq += 1
        write(formatSseEvent(seq, e))
      }
      timer = setInterval(() => write(': ping\n\n'), opts.heartbeatMs ?? HEARTBEAT_MS)
      void (async () => {
        try {
          await run(emit)
        } catch {
          /* run 이 처리한다 */
        } finally {
          if (timer) clearInterval(timer)
          timer = null
          if (!closed) {
            closed = true
            try {
              controller.close()
            } catch {
              /* 이미 닫힘 */
            }
          }
        }
      })()
    },
    cancel() {
      // 클라이언트가 떠났다 — 쓰기만 멈춘다. 루프는 계속 돌며 저장한다.
      closed = true
      if (timer) clearInterval(timer)
      timer = null
    },
  })

  return new Response(stream, { headers: SSE_HEADERS })
}

/**
 * 스트림 전 JSON 오류 — 409/410 처럼 ErrorCodes 에 없는 상태도 그대로. 모양은 apiError 와 같다
 * ({ success:false, error:{ code, message, status, details? } }). message 는 한국어.
 */
export function agentJsonError(
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>
): Response {
  return new Response(
    JSON.stringify({
      success: false,
      error: { code, message, status, ...(details ? { details } : {}) },
    }),
    {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    }
  )
}
