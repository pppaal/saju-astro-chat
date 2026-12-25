// A refusal for too few credits (402) says what the action takes and what the account has. apiFetch hands both
// numbers on with the signal that opens the window. The caller still gets the whole answer, and the window opens
// in any case, also when the answer has no body, a broken one, or one that never ends.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiFetch, CREDIT_MODAL_EVENT, CREDIT_UPDATE_EVENT } from '@/lib/api/ApiClient'

const JSON_HEADERS = { 'Content-Type': 'application/json' }

let seen: Array<Record<string, unknown>>
let order: string[]
const onSignal = (e: Event) => {
  seen.push((e as CustomEvent).detail)
  order.push('window')
}
const onBalance = () => order.push('balance')

function answer(res: Response | Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn().mockReturnValue(Promise.resolve(res)))
}

beforeEach(() => {
  seen = []
  order = []
  window.addEventListener(CREDIT_MODAL_EVENT, onSignal)
  window.addEventListener(CREDIT_UPDATE_EVENT, onBalance)
})

afterEach(() => {
  window.removeEventListener(CREDIT_MODAL_EVENT, onSignal)
  window.removeEventListener(CREDIT_UPDATE_EVENT, onBalance)
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('apiFetch hands the numbers of a refusal on', () => {
  it('sends what the action takes and what is left with the signal', async () => {
    const body = { error: 'insufficient_credits', required: 25, remaining: 5 }
    answer(new Response(JSON.stringify(body), { status: 402, headers: JSON_HEADERS }))
    const res = await apiFetch('/api/year-report', { method: 'POST' })
    expect(seen).toEqual([{ kind: 'depleted', required: 25, remaining: 5 }])
    // The caller reads the same answer as before.
    expect(res.status).toBe(402)
    expect(res.bodyUsed).toBe(false)
    expect(await res.json()).toEqual(body)
  })

  it('the signal comes before the answer, and once', async () => {
    answer(
      new Response(JSON.stringify({ required: 1, remaining: 0 }), {
        status: 402,
        headers: JSON_HEADERS,
      })
    )
    await apiFetch('/api/counselor/realtime', { method: 'POST' }).then(() => order.push('caller'))
    expect(order).toEqual(['window', 'balance', 'caller'])
  })

  it('passes on only the numbers that the answer has', async () => {
    answer(new Response(JSON.stringify({ required: 1 }), { status: 402, headers: JSON_HEADERS }))
    await apiFetch('/api/compatibility/counselor', { method: 'POST' })
    expect(seen).toEqual([{ kind: 'depleted', required: 1 }])
  })

  it.each([
    ['no body', null],
    ['an empty body', ''],
    ['a page instead of JSON', '<html><body>Payment required</body></html>'],
    ['half a JSON', '{"required": 25, "rema'],
    ['a list', '[25, 5]'],
    ['words instead of numbers', '{"required": "25", "remaining": "five"}'],
  ])('opens the window without numbers for %s, and the caller can read it', async (_, body) => {
    answer(new Response(body, { status: 402 }))
    const res = await apiFetch('/api/anything', { method: 'POST' })
    expect(seen).toEqual([{ kind: 'depleted' }])
    expect(await res.text()).toBe(body ?? '')
  })

  it('opens the window although the body never ends', async () => {
    vi.useFakeTimers()
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"required": 25,'))
      },
    })
    answer(new Response(body, { status: 402, headers: JSON_HEADERS }))
    const done = apiFetch('/api/anything', { method: 'POST' })
    await vi.advanceTimersByTimeAsync(3000)
    expect(seen).toEqual([{ kind: 'depleted' }])
    expect((await done).status).toBe(402)
  })

  it('opens the window although the connection breaks inside the body', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error('connection lost'))
      },
    })
    answer(new Response(body, { status: 402, headers: JSON_HEADERS }))
    const res = await apiFetch('/api/anything', { method: 'POST' })
    expect(seen).toEqual([{ kind: 'depleted' }])
    expect(res.status).toBe(402)
  })

  it('opens the window for an answer that cannot be copied', async () => {
    answer({ ok: false, status: 402, json: async () => ({}) } as unknown as Response)
    await apiFetch('/api/anything', { method: 'POST' })
    expect(seen).toEqual([{ kind: 'depleted' }])
  })

  it('leaves no timer behind', async () => {
    vi.useFakeTimers()
    answer(new Response(JSON.stringify({ required: 2, remaining: 1 }), { status: 402 }))
    await apiFetch('/api/anything')
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('apiFetch leaves every other answer alone', () => {
  it.each([200, 401, 409, 429, 500, 503])('does not copy or read a %i', async (status) => {
    const res = new Response(JSON.stringify({ required: 25, remaining: 5 }), { status })
    const clone = vi.spyOn(res, 'clone')
    answer(res)
    expect(await apiFetch('/api/anything', { method: 'POST' })).toBe(res)
    expect(clone).not.toHaveBeenCalled()
    expect(res.bodyUsed).toBe(false)
    expect(seen.filter((d) => d.kind === 'depleted')).toEqual([])
  })

  it('stays silent and reads nothing when the caller shows the refusal itself', async () => {
    const res = new Response(JSON.stringify({ required: 2, remaining: 1 }), { status: 402 })
    const clone = vi.spyOn(res, 'clone')
    answer(res)
    expect(await apiFetch('/api/tarot', { method: 'POST', suppressAuthModal: true })).toBe(res)
    expect(clone).not.toHaveBeenCalled()
    expect(seen).toEqual([])
  })
})
