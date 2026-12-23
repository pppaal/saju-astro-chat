/**
 * GA 로 보내는 페이지 URL 에서 개인 정보 쿼리(출생 정보·?persons=·질문 텍스트)를 뺀다.
 * 유입 출처(utm_*)·lang 같은 키는 남긴다 — 캠페인 귀속은 그대로.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'

let pathname = '/'
let search = ''
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(search),
}))
vi.mock('@/contexts/ConsentContext', () => ({ useConsent: () => ({ status: 'granted' }) }))
vi.mock('next/script', () => ({
  default: (props: { id?: string; dangerouslySetInnerHTML?: { __html: string } }) => (
    <div data-testid="script" data-id={props.id ?? ''}>
      {props.dangerouslySetInnerHTML?.__html ?? ''}
    </div>
  ),
}))

import { GoogleAnalytics } from '@/components/analytics/GoogleAnalytics'
import {
  ANALYTICS_REDACTED_PARAMS,
  redactAnalyticsSearch,
  redactedPagePath,
} from '@/lib/analytics/redactPageUrl'
import { buildCounselorHref } from '@/app/(main)/birthInfoStorage'

const person = (name: string, date: string) => ({
  name,
  date,
  time: '08:30',
  timeUnknown: false,
  city: 'Austin',
  latitude: 30.27,
  longitude: -97.74,
  timeZone: 'America/Chicago',
  gender: 'F',
})

describe('redactAnalyticsSearch', () => {
  it('drops the compat counselor ?persons= pair', () => {
    const pair = [person('Jane Roe', '1990-01-02'), person('John Poe', '1988-03-04')]
    const out = redactedPagePath(
      '/compatibility/counselor',
      `persons=${encodeURIComponent(JSON.stringify(pair))}`
    )
    expect(out).toBe('/compatibility/counselor')
    expect(out).not.toMatch(/Jane|1990|Austin/)
  })

  it('drops counselor deep-link birth params and question text, keeps utm and lang', () => {
    const href = buildCounselorHref(
      {
        name: 'Jane Roe',
        birthDate: '1990-01-02',
        birthTime: '08:30',
        gender: 'female',
        city: 'Austin',
        latitude: 30.27,
        longitude: -97.74,
        timeZone: 'America/Chicago',
        birthTimeUnknown: false,
        savedAt: '2026-12-10T00:00:00.000Z',
      },
      'Will I find love this year?',
      'en'
    )
    const qs = `${href.split('?')[1]}&utm_source=threads&utm_campaign=goat`
    const out = redactAnalyticsSearch(qs)
    expect(out).toBe('?lang=en&utm_source=threads&utm_campaign=goat')
  })

  it('drops the key of an invite: whoever has it sees the name behind it', () => {
    expect(redactedPagePath('/compatibility/free', 'invite=Ab12Cd34&utm_source=ig')).toBe(
      '/compatibility/free?utm_source=ig'
    )
  })

  it('drops the key of a shared reading, which is its address', () => {
    expect(redactedPagePath('/r/Ab12-Cd_34', 'to=friend')).toBe('/r/[token]?to=friend')
    expect(redactedPagePath('/ko/r/Ab12Cd34', '')).toBe('/ko/r/[token]')
    for (const path of ['/report', '/r', '/tarot/r/three']) {
      expect(redactedPagePath(path, '')).toBe(path)
    }
  })

  it('drops the /destiny · /calendar birth override and draft questions', () => {
    expect(
      redactAnalyticsSearch(
        '?date=1990-01-02&time=08:30&lat=30.2&lng=-97.7&tz=America%2FChicago&gender=female&name=Jane&place=Austin&tu=0&draft=hi&q=hey&question=x&initialQuestion=y&email=a%40b.c'
      )
    ).toBe('')
    expect(redactAnalyticsSearch('')).toBe('')
    expect(redactAnalyticsSearch(null)).toBe('')
    expect(redactedPagePath('/pricing', 'utm_source=ig')).toBe('/pricing?utm_source=ig')
  })
})

describe('GoogleAnalytics page URL', () => {
  const gtag = vi.fn()
  beforeEach(() => {
    cleanup()
    gtag.mockReset()
    ;(window as unknown as { gtag?: unknown }).gtag = gtag
  })
  afterEach(() => {
    delete (window as unknown as { gtag?: unknown }).gtag
  })

  it('sends page_path and page_location without personal query keys', () => {
    pathname = '/compatibility/counselor'
    search = `persons=${encodeURIComponent('[{"name":"Jane Roe","date":"1990-01-02"}]')}&utm_source=threads`
    render(<GoogleAnalytics gaId="G-TEST123" />)
    const config = gtag.mock.calls.find((c) => c[0] === 'config')
    expect(config).toBeTruthy()
    const params = config![2] as { page_path: string; page_location: string }
    expect(params.page_path).toBe('/compatibility/counselor?utm_source=threads')
    expect(params.page_location).toBe(`${window.location.origin}${params.page_path}`)
    expect(JSON.stringify(config)).not.toMatch(/Jane|1990|persons/)
  })

  it('the first-load inline config strips the same keys', () => {
    pathname = '/'
    search = ''
    const { getAllByTestId } = render(<GoogleAnalytics gaId="G-TEST123" />)
    const inline = getAllByTestId('script').find((el) => el.dataset.id === 'google-analytics')
    const html = inline?.textContent ?? ''
    expect(html).toContain(JSON.stringify(ANALYTICS_REDACTED_PARAMS))
    expect(html).toContain('searchParams.delete(k)')
    expect(html).toContain('page_location: dpUrl.origin + dpUrl.pathname + dpUrl.search')

    // Run it for a shared reading: neither its key nor a query with somebody's data gets out.
    const dataLayer: unknown[] = []
    const location = 'https://destinypal.example/r/Ab12Cd34?to=friend&draft=hi'
    new Function('window', 'dataLayer', html)(
      { dataLayer, location: { href: location } },
      dataLayer
    )
    const sent = JSON.stringify(dataLayer.map((call) => [...(call as ArrayLike<unknown>)]))
    expect(sent).toContain('"page_path":"/r/[token]?to=friend"')
    expect(sent).not.toMatch(/Ab12Cd34|draft/)
  })
})
