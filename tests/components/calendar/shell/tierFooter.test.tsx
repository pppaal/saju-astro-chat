/**
 * 상담사 CTA · 푸시 배너가 티어 스크롤 *안* 에 있어야 도달할 수 있다(캘린더 감사 ui-run-01).
 * 셸 루트가 100dvh · overflow hidden 이고 스크롤은 .tierScroll 안에서만 일어나, 셸 *뒤* 에
 * 붙인 CTA 는 폰·데스크톱 어디서도 스크롤로 닿지 않았다(월 끝에서 스와이프하면 일 티어로 줌인).
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/components/calendar/shell/Starfield', () => ({
  Starfield: React.forwardRef(function MockStarfield(_p: unknown, ref: React.Ref<unknown>) {
    React.useImperativeHandle(ref, () => ({ setCamDepth: () => {} }), [])
    return null
  }),
}))
vi.mock('@/components/calendar/shell/DestinypalTopbar', () => ({ DestinypalTopbar: () => null }))
vi.mock('@/components/calendar/shell/DestinypalRail', () => ({ DestinypalRail: () => null }))

import { DestinypalShell } from '@/components/calendar/shell/DestinypalShell'
import styles from '@/components/calendar/styles/shell.module.css'

describe('DestinypalShell — tierFooter renders inside each tier scroller', () => {
  it('month and day tiers end with the footer, inside .tierScroll', () => {
    render(
      <DestinypalShell
        topbar={{ whoBirthLine: '', place: '', ilganHanja: '' }}
        renderMonth={() => <div>month body</div>}
        renderDay={() => <div>day body</div>}
        tierFooter={(id) => <a href="/destiny-counselor">ask-{id}</a>}
      />
    )
    for (const id of ['month', 'day']) {
      const cta = screen.getByText(`ask-${id}`)
      const scroller = cta.closest(`.${styles.tierScroll}`)
      expect(scroller).not.toBeNull()
      // CTA 는 그 티어 본문 *뒤* (스크롤 끝) 에 온다.
      const body = screen.getByText(`${id} body`)
      expect(scroller!.contains(body)).toBe(true)
      expect(body.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })
})
