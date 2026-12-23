/**
 * /free 허브 — 큰 버튼은 로그인 없이 결과가 나오는 곳으로, 목록은 어드민이 세는 무료 도구와 같은 순서로.
 * 무료 2027 미리보기 카드(성장 계획 #2)는 판매 킬 스위치(YEAR_REPORT_2027)가 켜졌을 때만, 달력 카드 바로 뒤에.
 * 달력 카드 문구는 '쉬어 갈 날' 표현(광고 안전 — 돈 · 건강 약속 없음).
 */
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ usePathname: () => '/free' }))
vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))

import FreeFunnelHub, { generateMetadata } from '@/app/free/page'
import { FREE_TOOL_PATHS } from '@/lib/free/freeToolPaths'
import { recordCounter } from '@/lib/metrics/index'
import { HUB_PATH } from '@/lib/zodiacYear/paths'
import { linksIn, showPage } from '../../helpers/sitePage'

const list = () => screen.getByRole('region', { name: 'Where to start' })
const row = (href: string) => list().querySelector(`a[href="${href}"]`)?.closest('li')

afterEach(() => {
  cleanup()
  delete process.env.YEAR_REPORT_2027
})

describe('/free hub', () => {
  it('sends the big button to a result that needs no account, and counts the visit', async () => {
    showPage(await FreeFunnelHub())
    expect(screen.getByRole('link', { name: 'See my result' }).getAttribute('href')).toBe(
      '/integrated-report'
    )
    expect(recordCounter).toHaveBeenCalledWith('funnel.free_hub.viewed', 1)
  })

  it('shows "When does your 2027 start" right after the calendar (flag on by default)', async () => {
    showPage(await FreeFunnelHub())
    // The line under the list leads to the animals' year. It isn't one of the counted tools.
    const hrefs = linksIn(list()).filter((href) => href !== HUB_PATH)
    expect(hrefs).toEqual([...FREE_TOOL_PATHS])
    expect(hrefs.indexOf('/2027')).toBe(hrefs.indexOf('/calendar') + 1)
    const year = row('/2027')?.textContent ?? ''
    expect(year).toContain('When does your 2027 start')
    expect(year).toContain('A free preview from your birth date')
    const calendar = row('/calendar')?.textContent ?? ''
    expect(calendar).toContain('take-it-easy days')
    for (const text of [year, calendar]) {
      expect(text).not.toMatch(/money|wealth|health|rich|cure|guarantee/i)
    }
  })

  it('drops the 2027 preview when the year sales kill switch is off (the page would 404)', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    showPage(await FreeFunnelHub())
    const hrefs = linksIn(list())
    expect(hrefs).not.toContain('/2027')
    expect(hrefs).toContain('/calendar')
  })

  it('has the site name once in its title: the root layout adds it there, not to shared links', async () => {
    const { title, openGraph, twitter } = await generateMetadata()
    expect(title).toBe('Saju and the stars describe the same person — free cross-check')
    expect(openGraph?.title).toBe(`${title} | DestinyPal`)
    expect(twitter?.title).toBe(`${title} | DestinyPal`)
  })
})
