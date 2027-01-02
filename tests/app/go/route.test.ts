// @vitest-environment node
//
// GET /go/<place> — the one link each of our profiles carries. The page behind it changes at midnight
// US Eastern, the day of the posts, and nothing typed into the address reaches the answer.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const postGoal = vi.hoisted(() => vi.fn(async () => 'goal_own'))
vi.mock('@/lib/sales/store', () => ({ postGoal }))

import { GET } from '@/app/go/[place]/route'
import sitemap from '@/app/sitemap'
import { proxy } from '@/proxy'

const visit = (place: string, address = `https://destinypal.com/go/${place}`) =>
  GET(new Request(address), { params: Promise.resolve({ place }) })

const opens = async (place: string) => (await visit(place)).headers.get('location')

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv('YEAR_REPORT_2027', undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('/go/<place>', () => {
  it('opens the calendar until midnight Eastern on Dec 26, then the 2027 page', async () => {
    vi.setSystemTime(new Date('2026-12-26T04:59:59Z'))
    expect(await opens('threads')).toBe(
      '/calendar?utm_source=threads&utm_medium=bio&utm_campaign=bio_cal'
    )
    vi.setSystemTime(new Date('2026-12-26T05:00:00Z'))
    expect(await opens('threads')).toBe(
      '/2027?utm_source=threads&utm_medium=bio&utm_campaign=bio_y27'
    )
  })

  it('opens the 2027 page until midnight Eastern after Feb 6, then the calendar again', async () => {
    vi.setSystemTime(new Date('2027-02-07T04:59:59Z'))
    expect(await opens('instagram')).toBe(
      '/2027?utm_source=instagram&utm_medium=bio&utm_campaign=bio_y27'
    )
    vi.setSystemTime(new Date('2027-02-07T05:00:00Z'))
    expect(await opens('instagram')).toBe(
      '/calendar?utm_source=instagram&utm_medium=bio&utm_campaign=bio_cal'
    )
  })

  it('opens the calendar in every week while the 2027 page is switched off', async () => {
    vi.setSystemTime(new Date('2027-01-10T17:00:00Z'))
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    expect(await opens('tiktok')).toBe(
      '/calendar?utm_source=tiktok&utm_medium=bio&utm_campaign=bio_cal'
    )
  })

  it('opens the calendar when all posts lead to the calendar, and asks for an answer without waiting', async () => {
    vi.setSystemTime(new Date('2027-01-11T03:00:00Z'))
    postGoal.mockResolvedValueOnce('goal_calendar')
    expect(await opens('instagram')).toBe(
      '/calendar?utm_source=instagram&utm_medium=bio&utm_campaign=bio_cal'
    )
    // the day of the posts, not the day of the clock in London
    expect(postGoal).toHaveBeenLastCalledWith('2027-01-10', { visitorWaits: true })
  })

  it('is a temporary forward that nobody keeps', async () => {
    const res = await visit('youtube')
    expect(res.status).toBe(307)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(res.headers.get('x-robots-tag')).toBe('noindex')
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(await res.text()).toBe('')
  })

  it('drops what a profile app adds to the address: the marks are always our own', async () => {
    vi.setSystemTime(new Date('2026-12-24T17:00:00Z'))
    const res = await visit(
      'instagram',
      'https://destinypal.com/go/instagram?utm_source=ig&utm_content=link_in_bio&next=//evil.example'
    )
    expect(res.headers.get('location')).toBe(
      '/calendar?utm_source=instagram&utm_medium=bio&utm_campaign=bio_cal'
    )
  })

  it.each([
    ['nothing', ''],
    ['dots', '..'],
    ['dots and slashes', '../../admin'],
    ['two slashes', '//evil.example'],
    ['a backslash', '/\\evil.example'],
    ['another site', 'https://evil.example'],
    ['our place and another site', 'threads//evil.example'],
    ['a script', 'javascript:alert(1)'],
    ['encoded slashes', '%2F%2Fevil.example'],
    ['twice encoded slashes', '%252F%252Fevil.example'],
    ['a line break', 'threads\r\nSet-Cookie: a=b'],
    ['an encoded line break', 'threads%0d%0aLocation:%20https://evil.example'],
    ['a zero byte', 'threads\u0000'],
    ['our place with a mark of its own', 'threads&utm_source=x'],
    ['a name every object has', 'constructor'],
    ['the same letters from another alphabet', 'thre\u0430ds'],
    ['wide letters', '\uff54\uff48\uff52\uff45\uff41\uff44\uff53'],
    ['Korean letters', '\uc4f0\ub808\ub4dc'],
    ['half a character', '\ud83d'],
    ['a very long name', 'threads'.repeat(20_000)],
  ])('an unknown place opens the plain calendar: %s', async (_name, place) => {
    // in the weeks of the 2027 page too
    vi.setSystemTime(new Date('2027-01-10T17:00:00Z'))
    const res = await visit(place, 'https://destinypal.com/go/x')
    expect(res.status).toBe(307)
    expect([...res.headers]).toEqual([
      ['cache-control', 'no-store'],
      ['location', '/calendar'],
      ['x-robots-tag', 'noindex'],
    ])
  })

  it('lets a first visit from inside the Instagram app through: no sign-in, no language forward', () => {
    const res = proxy(
      new NextRequest('https://destinypal.com/go/instagram', {
        headers: {
          accept: 'text/html,application/xhtml+xml',
          'accept-language': 'ko-KR,ko;q=0.9',
          'user-agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22C152 Instagram 361.0.0.35.82 (iPhone16,2; iOS 18_2; en_US)',
        },
      })
    )
    expect(res.headers.get('x-middleware-next')).toBe('1')
    expect(res.headers.get('location')).toBeNull()
  })

  it('is not in the sitemap', () => {
    expect(sitemap().filter((e) => /\/go(\/|$)/.test(e.url))).toEqual([])
  })
})
