// "이 기기는 방문 수에서 빼기" 표시 — 쿠키 하나, 켜고 끄기, 서버가 읽는 법.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  COUNT_MARK_COOKIE,
  COUNT_MARK_MAX_AGE_SECONDS,
  cookieStringHasCountMark,
  isDeviceUncounted,
  requestHasCountMark,
  setDeviceUncounted,
} from '@/lib/analytics/countMark'

function captureCookieWrites(): { writes: string[]; restore: () => void } {
  const writes: string[] = []
  let jar = ''
  const spy = vi.spyOn(document, 'cookie', 'set').mockImplementation((v: string) => {
    writes.push(v)
    const [pair] = v.split(';')
    jar = /Max-Age=0(?:;|$)/i.test(v) ? '' : pair
  })
  const getter = vi.spyOn(document, 'cookie', 'get').mockImplementation(() => jar)
  return {
    writes,
    restore: () => {
      spy.mockRestore()
      getter.mockRestore()
    },
  }
}

describe('countMark', () => {
  let cookies: ReturnType<typeof captureCookieWrites>
  beforeEach(() => {
    cookies = captureCookieWrites()
  })
  afterEach(() => cookies.restore())

  it('표시가 없으면 세고, 켜면 빼고, 끄면 다시 센다', () => {
    expect(isDeviceUncounted()).toBe(false)
    expect(setDeviceUncounted(true)).toBe(true)
    expect(isDeviceUncounted()).toBe(true)
    expect(setDeviceUncounted(false)).toBe(true)
    expect(isDeviceUncounted()).toBe(false)
  })

  it('쿠키는 이름 하나 · 값 1 · 전체 경로 · Lax · 400일, 개인정보 없음', () => {
    setDeviceUncounted(true)
    expect(COUNT_MARK_COOKIE).toBe('dp_no_count')
    expect(COUNT_MARK_MAX_AGE_SECONDS).toBe(34_560_000)
    const [written] = cookies.writes
    expect(written.startsWith('dp_no_count=1; Path=/; Max-Age=34560000; SameSite=Lax')).toBe(true)
    expect(written).not.toContain('@')
  })

  it('쿠키가 막힌 브라우저면 false — 화면이 "빠졌어요"라고 거짓말하지 않는다', () => {
    cookies.restore()
    const blocked = vi.spyOn(document, 'cookie', 'set').mockImplementation(() => undefined)
    const empty = vi.spyOn(document, 'cookie', 'get').mockImplementation(() => '')
    expect(setDeviceUncounted(true)).toBe(false)
    blocked.mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(setDeviceUncounted(true)).toBe(false)
    empty.mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(isDeviceUncounted()).toBe(false)
    blocked.mockRestore()
    empty.mockRestore()
    cookies = captureCookieWrites()
  })

  it('쿠키 문자열에서 정확히 이 표시만 읽는다', () => {
    expect(cookieStringHasCountMark('a=1; dp_no_count=1; b=2')).toBe(true)
    expect(cookieStringHasCountMark('dp_no_count=1')).toBe(true)
    expect(cookieStringHasCountMark('dp_no_count=0')).toBe(false)
    expect(cookieStringHasCountMark('dp_no_count=')).toBe(false)
    expect(cookieStringHasCountMark('xdp_no_count=1')).toBe(false)
    expect(cookieStringHasCountMark('dp_no_count_x=1')).toBe(false)
    expect(cookieStringHasCountMark('other=dp_no_count=1')).toBe(false)
    expect(cookieStringHasCountMark('dp_no_count')).toBe(false)
    expect(cookieStringHasCountMark('')).toBe(false)
    expect(cookieStringHasCountMark(null)).toBe(false)
  })

  it('요청 헤더에서도 같은 규칙으로 읽는다', () => {
    const req = (cookie?: string) => ({ headers: new Headers(cookie ? { cookie } : {}) })
    expect(requestHasCountMark(req('session=abc; dp_no_count=1'))).toBe(true)
    expect(requestHasCountMark(req('session=abc'))).toBe(false)
    expect(requestHasCountMark(req())).toBe(false)
  })
})
