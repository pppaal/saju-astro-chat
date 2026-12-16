/**
 * 답변별 소스 표시 + 불러온 대화의 소스 범위 복원(lastTurnSources).
 *
 * 한쪽 소스만으로 만든 답엔 작은 표시가 붙어, 사용자가 "점성만 골랐는데 점성이 안 간다"를 직접
 * 확인할 수 있다. 재개한 대화는 마지막 소스 태그로 선택이 돌아간다(태그 없는 옛 저장본이면 그대로).
 */
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import MessageRow from '@/components/destiny-map/MessageRow'
import { lastTurnSources } from '@/components/destiny-map/chat-types'
import type { Message } from '@/components/destiny-map/chat-constants'

const styles = new Proxy({} as Record<string, string>, { get: (_t, k) => String(k) })

const row = (message: Message, lang = 'en') =>
  render(<MessageRow message={message} index={0} lang={lang} styles={styles} />)

describe('MessageRow — single-source badge', () => {
  it('astro-only answer shows "Astrology only" (EN) / "점성만으로 본 답" (KO)', () => {
    const msg: Message = {
      role: 'assistant',
      content: 'Saturn is asking for patience this month.',
      sources: { saju: false, astro: true },
    }
    const { unmount } = row(msg)
    expect(screen.getByText('Astrology only')).toBeTruthy()
    unmount()
    row(msg, 'ko')
    expect(screen.getByText('점성만으로 본 답')).toBeTruthy()
  })

  it('saju-only answer shows "Saju only"', () => {
    row({ role: 'assistant', content: 'A steady year.', sources: { saju: true, astro: false } })
    expect(screen.getByText('Saju only')).toBeTruthy()
  })

  it('no badge for both, untagged, user turns or an empty streaming bubble', () => {
    const cases: Message[] = [
      { role: 'assistant', content: 'Both.', sources: { saju: true, astro: true } },
      { role: 'assistant', content: 'Old answer.' },
      { role: 'user', content: 'Love?', sources: { saju: false, astro: true } },
      { role: 'assistant', content: '', sources: { saju: false, astro: true } },
    ]
    for (const m of cases) {
      const { container, unmount } = row(m)
      expect(container.querySelector('.sourceBadge')).toBeNull()
      unmount()
    }
  })
})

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
