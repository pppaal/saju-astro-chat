/**
 * 신년 리포트 다시 쓰기의 마감 — 라우트가 기대는 공용 동작을 진짜 callClaude · fetchWithRetry 로 핀한다
 * (전역 fetch 만 가짜, 가짜 시계).
 *
 *  - year.report 정책의 timeoutMs(90초)는 요청한 timeoutMs 의 바닥이라, 남은 시간이 35초여도 timeoutMs
 *    만으로는 90초까지 간다. 라우트는 그래서 남은 시간에 abort 하는 신호를 함께 넘긴다.
 *  - 그 신호는 상태 코드 재시도(529 등)까지 끝낸다 — 재시도가 새 타임아웃을 받아도 마감은 그대로.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { callClaude } from '@/lib/llm/claude'

const abortError = () => {
  const e = new Error('The operation was aborted')
  e.name = 'AbortError'
  return e
}

/** 끝나지 않는 요청 — signal 이 abort 되면 그때 거절하고 시각을 남긴다. */
function hangingFetch(t0: number, aborts: number[]) {
  return (_u: unknown, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => {
        aborts.push(Date.now() - t0)
        reject(abortError())
      })
    })
}

function rewriteCall(signal: AbortSignal) {
  return callClaude({
    feature: 'year.report',
    label: 'year.report.retry',
    systemPrompt: 's',
    userPrompt: 'u',
    maxTokens: 8000,
    timeoutMs: 35_000,
    abortSignal: signal,
    retryOnTransportError: false,
  })
}

describe('year-report rewrite deadline (real callClaude)', () => {
  const savedKey = process.env.ANTHROPIC_API_KEY
  beforeEach(() => {
    vi.useFakeTimers()
    process.env.ANTHROPIC_API_KEY = 'test'
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    if (savedKey === undefined) delete process.env.ANTHROPIC_API_KEY
    else process.env.ANTHROPIC_API_KEY = savedKey
  })

  it('35 s left → the call ends at 35 s, not at the 90 s policy floor', async () => {
    const t0 = Date.now()
    const aborts: number[] = []
    vi.stubGlobal('fetch', vi.fn(hangingFetch(t0, aborts)))
    const deadline = new AbortController()
    setTimeout(() => deadline.abort(), 35_000)
    const p = rewriteCall(deadline.signal)
    p.catch(() => {})
    await vi.advanceTimersByTimeAsync(34_999)
    expect(aborts).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(aborts).toEqual([35_000])
    await expect(p).rejects.toThrow()
  })

  it('a 529 at 20 s and a hanging retry → still ends at 35 s (the retry does not get a fresh budget)', async () => {
    const t0 = Date.now()
    let calls = 0
    const aborts: number[] = []
    const hang = hangingFetch(t0, aborts)
    vi.stubGlobal(
      'fetch',
      vi.fn((u: unknown, init: RequestInit) => {
        calls += 1
        if (calls === 1)
          return new Promise<Response>((resolve) =>
            setTimeout(() => resolve(new Response('overloaded', { status: 529 })), 20_000)
          )
        return hang(u, init)
      })
    )
    const deadline = new AbortController()
    setTimeout(() => deadline.abort(), 35_000)
    const p = rewriteCall(deadline.signal)
    p.catch(() => {})
    await vi.advanceTimersByTimeAsync(35_000)
    expect(calls).toBe(2)
    expect(aborts).toEqual([35_000])
    await expect(p).rejects.toThrow()
  })
})
