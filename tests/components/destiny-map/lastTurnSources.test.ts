/**
 * 불러온 대화의 소스 범위 복원(lastTurnSources) — 재개한 대화는 마지막 소스 태그로 선택이 돌아간다
 * (태그 없는 옛 저장본이면 그대로). 답에 붙는 "From your Saju only" 줄은 Thread.test 에 있다.
 */
import { describe, it, expect } from 'vitest'
import { lastTurnSources } from '@/components/destiny-map/chat-types'
import type { Message } from '@/components/destiny-map/chat-constants'

describe('lastTurnSources', () => {
  it('returns the last tagged turn', () => {
    expect(
      lastTurnSources([
        { role: 'user', content: 'a', sources: { saju: true, astro: true } },
        { role: 'assistant', content: 'b', sources: { saju: true, astro: true } },
        { role: 'user', content: 'c', sources: { saju: false, astro: true } },
        { role: 'assistant', content: 'd', sources: { saju: false, astro: true } },
      ] as Message[])
    ).toEqual({ saju: false, astro: true })
  })

  it('skips untagged, malformed and empty tags; null when nothing usable', () => {
    expect(
      lastTurnSources([
        { role: 'user', sources: { saju: true, astro: false } },
        { role: 'assistant' },
        { role: 'assistant', sources: { saju: false, astro: false } },
        { role: 'assistant', sources: { saju: 'yes', astro: true } },
        { role: 'system', sources: { saju: false, astro: true } },
      ])
    ).toEqual({ saju: true, astro: false })
    expect(lastTurnSources([{ role: 'user' }, { role: 'assistant' }])).toBeNull()
    expect(lastTurnSources(null)).toBeNull()
  })
})
