/**
 * SelfLinkPanel — 셀프 링크 댓글 2주 테스트 카드(링크 단 날 vs 안 단 날의 첫 Threads 글).
 */

import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import SelfLinkPanel from '@/app/admin/social/SelfLinkPanel'
import type { SelfLinkView } from '@/lib/social/selfLinkReply'

const VIEW: SelfLinkView = {
  enabled: true,
  today: {
    date: '2026-12-09',
    postId: 'T1',
    replyId: 'R1',
    draftId: 'd1',
    category: 'tarot',
    url: 'https://destinypal.com/tarot/daily?utm_source=threads',
    at: '2026-12-09T13:10:00.000Z',
  },
  withLink: { days: 5, medianViews: 1234, medianLikes: 12, medianReplies: 3 },
  withoutLink: { days: 9, medianViews: 987, medianLikes: 8, medianReplies: 2 },
  rows: [],
}

describe('SelfLinkPanel', () => {
  it('shows both groups side by side and today’s link', () => {
    render(<SelfLinkPanel view={VIEW} />)
    const panel = screen.getByTestId('self-link-panel')
    expect(panel.textContent).toContain('링크 단 날 5일')
    expect(panel.textContent).toContain('1,234')
    expect(panel.textContent).toContain('링크 없는 날 9일')
    expect(panel.textContent).toContain('987')
    expect(panel.textContent).toContain('tarot 링크 달림 (13:10 UTC)')
    expect(panel.textContent).toContain('켜짐')
  })

  it('off and nothing today', () => {
    render(<SelfLinkPanel view={{ ...VIEW, enabled: false, today: null }} />)
    const panel = screen.getByTestId('self-link-panel')
    expect(panel.textContent).toContain('SOCIAL_SELF_LINK_REPLY=off')
    expect(panel.textContent).toContain('아직 없음')
  })
})
