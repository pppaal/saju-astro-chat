/**
 * 쉬운 달력 공유(성장 계획 #5) — 기존 공유 라우트로 /r/{token} 링크를 만들고 휴대폰 공유 시트
 * (navigator.share) 또는 클립보드로 넘긴다. 보내는 본문은 shareCalendar.ts 가 PlainMonth 에서 만든
 * 표시 · 짧은 글뿐이다 — 주소창(출생 쿼리)은 절대 보내지도 공유하지도 않는다.
 *
 * 결과: 'shared'(공유 시트에서 보냄) · 'copied'(링크 복사) · 'aborted'(사용자가 시트를 닫음) ·
 * 'failed'(링크를 못 만듦 · 복사도 못 함). 퍼널 calendar.share 는 부르는 쪽이 'shared' · 'copied' 에서만 센다.
 */
import { apiFetch } from '@/lib/api'
import { logger } from '@/lib/logger'

export type ShareOutcome = 'shared' | 'copied' | 'aborted' | 'failed'

export const MONTH_SHARE_API = '/api/calendar/share'
export const DAY_SHARE_API = '/api/calendar/day/share'

/** 링크 만들기 — 성공하면 공개 URL(/r/{token}), 아니면 null. */
export async function createShareUrl(endpoint: string, body: object): Promise<string | null> {
  try {
    const res = await apiFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      suppressAuthModal: true,
    })
    const json = (await res.json().catch(() => null)) as { data?: { url?: string } } | null
    const url = json?.data?.url
    if (!res.ok || !url || !/\/r\/[A-Za-z0-9_-]+$/.test(url)) return null
    return url
  } catch (err) {
    logger.warn('[calendar share] link create failed', err instanceof Error ? err.message : err)
    return null
  }
}

/** 만든 링크를 내보낸다 — 공유 시트가 있으면 시트, 없거나 실패하면 클립보드. */
export async function handOff(url: string, title: string, text: string): Promise<ShareOutcome> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined
  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({ title, text, url })
      return 'shared'
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') return 'aborted'
    }
  }
  try {
    await nav?.clipboard?.writeText(url)
    return nav?.clipboard ? 'copied' : 'failed'
  } catch {
    return 'failed'
  }
}
