/**
 * 푸시 배너를 받는 동안에도 달력은 눌린다.
 *
 * next/dynamic(앱 라우터)은 loading 이 없으면 Suspense 를 두르지 않는다. 배너가 달력과 같은 경계 안에서
 * 바로 lazy 로 서면, 배너 조각이 올 때까지 달력 전체의 하이드레이션이 멈추고 그 사이의 탭이 사라진다.
 */
import { Suspense } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

// 앱 라우터 빌드가 쓰는 dynamic(vitest 는 pages 용을 고른다).
vi.mock('next/dynamic', async () => {
  const mod = await import('next/dist/shared/lib/app-dynamic')
  return {
    default: (mod as unknown as { default: { default?: unknown } }).default.default ?? mod.default,
  }
})

import { DailyFortunePushBanner } from '@/app/calendar/preview/tierView'

describe('the push banner next to the calendar', () => {
  it('does not hold back the calendar while its code is loading', () => {
    render(
      <Suspense fallback={<p>frame</p>}>
        <button type="button">Dec 23</button>
        <DailyFortunePushBanner locale="en" />
      </Suspense>
    )
    // 첫 렌더(배너 조각은 아직 안 왔다): 달력이 그대로 서 있어야 한다.
    expect(screen.queryByText('frame')).toBeNull()
    expect(screen.getByRole('button', { name: 'Dec 23' })).toBeVisible()
  })
})
