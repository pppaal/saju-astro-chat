/**
 * 통합 리포트 — 방문자가 적지 않은 이름 · 도시를 적은 것처럼 보여 주지 않는다.
 *
 * 예전엔 도시를 비우면 'Seoul, Republic of Korea' 와 서울 좌표가, 이름을 비우면 'Client' 가 나왔다.
 * 계산은 그대로다(좌표 미상 처리 — birthCityUnknown). 화면에서 그 줄만 뺀다.
 */
import React, { type ReactElement, type ReactNode } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'en' }) }) }))
vi.mock('@/components/seo/SEO', () => ({ getServerLocale: async () => 'en' }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn() }))
vi.mock('@/components/report/CounselorCTA', () => ({ default: () => null }))
vi.mock('@/components/referral/ReferralInviteButton', () => ({ default: () => null }))
vi.mock('@/components/report/integrated/viral/ReportInviteTracker', () => ({
  default: () => null,
}))
vi.mock('@/components/birth/BirthGate', () => ({ default: () => null }))

import IntegratedReportPage from '@/app/(main)/integrated-report/page'
import { IntegratedReport } from '@/components/report/integrated/IntegratedReport'

function findReport(node: ReactNode): ReactElement | null {
  if (Array.isArray(node)) return node.map(findReport).find(Boolean) ?? null
  if (!React.isValidElement<{ children?: ReactNode }>(node)) return null
  return node.type === IntegratedReport ? node : findReport(node.props.children)
}

async function reportText(extra: Record<string, string>): Promise<string> {
  const tree = await IntegratedReportPage({
    searchParams: Promise.resolve({
      date: '1992-04-08',
      time: '09:30',
      tu: '0',
      tz: 'America/Chicago',
      gender: 'female',
      ...extra,
    }),
  })
  return renderToStaticMarkup(findReport(tree)!)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
}

describe('통합 리포트 — 적지 않은 칸', () => {
  it('이름과 도시를 비우면 지어낸 이름 · 도시 · 좌표가 없다', async () => {
    const text = await reportText({})
    expect(text).not.toContain('Seoul')
    expect(text).not.toContain('Client')
    expect(text).not.toContain('Coordinates')
    expect(text).not.toContain('We turned your birthplace')
    // 이름이 없으면 가운뎃점도 없다 — 성별과 생일만 남는다.
    expect(text).toMatch(/on one page\s+F\s+Gregorian/)
  }, 60_000)

  it('적은 이름과 도시는 그대로 나온다', async () => {
    const text = await reportText({
      name: 'Test Person',
      place: 'Austin, Texas, US',
      lat: '30.2672',
      lng: '-97.7431',
    })
    expect(text).toMatch(/Test Person\s+·\s+F\s+Gregorian/)
    expect(text).toContain('Austin, Texas, US')
    expect(text).toContain('30.27°N')
  }, 60_000)
})
