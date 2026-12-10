import React from 'react'
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import {
  StoryShareFrame,
  STORY_THEME_AMBER,
  STORY_THEME_NIGHT,
} from '@/components/share/StoryShareFrame'
import { TarotShareCard } from '@/components/tarot/TarotShareCard'
import { CompatShareCard } from '@/components/compatibility/CompatShareCard'
import { LifeShareCard } from '@/components/calendar/LifeShareCard'
import { ReportShareCard } from '@/components/report/integrated/viral/ReportShareCard'
import {
  storySafeCompat,
  storySafeLife,
  storySafeReport,
  storySafeTarot,
} from '@/lib/share/storySafe'
import { compat, life, report, tarot } from './storyFixtures'

afterEach(() => cleanup())

describe('StoryShareFrame (1080x1920)', () => {
  it('is a 9:16 frame with the brand domain and the optional @handle', () => {
    render(
      <StoryShareFrame theme={STORY_THEME_NIGHT} domain="destinypal.com" handle="destinypal">
        <div data-testid="square-card" />
      </StoryShareFrame>
    )
    const frame = screen.getByTestId('story-share-frame')
    expect(frame.style.width).toBe('1080px')
    expect(frame.style.height).toBe('1920px')
    expect(screen.getByTestId('story-domain')).toHaveTextContent('destinypal.com')
    expect(screen.getByTestId('story-handle')).toHaveTextContent('@destinypal')
    expect(screen.getByTestId('square-card')).toBeInTheDocument()
  })

  it('omits the handle line when no handle is configured', () => {
    render(
      <StoryShareFrame theme={STORY_THEME_NIGHT} domain="destinypal.com" handle={null}>
        <div />
      </StoryShareFrame>
    )
    expect(screen.queryByTestId('story-handle')).not.toBeInTheDocument()
    expect(screen.getByTestId('story-share-frame').textContent).not.toContain('@')
  })

  // 실제 카드 + 스토리 안전 데이터로 렌더 → 이름·생년월일·질문·크레딧 문구가 없어야 한다.
  const cases: Array<[string, React.ReactNode, RegExp]> = [
    ['tarot', <TarotShareCard key="t" data={storySafeTarot(tarot)} />, /Jessica|call me back/],
    [
      'compatibility',
      <CompatShareCard key="c" data={storySafeCompat(compat)} />,
      /Jessica|Michael/,
    ],
    ['life', <LifeShareCard key="l" data={storySafeLife(life)} />, /1991|2071|at 34/],
    ['report', <ReportShareCard key="r" data={storySafeReport(report)} />, /Jessica|1991-03-14/],
  ]
  it.each(cases)(
    '%s story image carries no names, birth data or credit offers',
    (_k, card, pii) => {
      render(
        <StoryShareFrame theme={STORY_THEME_AMBER} domain="destinypal.com" handle="destinypal">
          {card}
        </StoryShareFrame>
      )
      const text = screen.getByTestId('story-share-frame').textContent ?? ''
      expect(text).not.toMatch(pii)
      expect(text).not.toMatch(/credit|크레딧/i)
      expect(text).toContain('destinypal.com')
    }
  )
})
