// GET /api/next-card: the same public answer for everybody, and today's cards whenever something is wrong.
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const served = vi.hoisted(() => vi.fn())
vi.mock('@/lib/sales/store', () => ({ servedCards: served }))

import { GET } from '@/app/api/next-card/route'
import { FIRST_CARDS } from '@/lib/sales/types'

const FIRST = { ...FIRST_CARDS, year_top: 'year_none' }

const ask = async () => {
  const res = await GET(new NextRequest('http://localhost:3000/api/next-card'))
  return { res, body: await res.json() }
}
afterEach(() => {
  vi.unstubAllEnvs()
  served.mockReset()
})

describe('GET /api/next-card', () => {
  it('answers with what stands at each place of the pages and nothing else', async () => {
    const cards = {
      calendar: 'calendar_year',
      couple: 'couple_start',
      daily: 'daily_today',
      year_top: 'year_price',
    }
    served.mockResolvedValue(cards)
    const { res, body } = await ask()
    expect(res.status).toBe(200)
    expect(body).toEqual({ success: true, data: { cards } })
  })

  it('may be kept for a minute by the server network, and sets no cookie', async () => {
    served.mockResolvedValue(FIRST_CARDS)
    const { res } = await ask()
    const kept = 'public, s-maxage=60, stale-while-revalidate=300'
    expect(res.headers.get('cache-control')).toBe(kept)
    // vercel.json names the line above for every /api path, but not this one.
    expect(res.headers.get('vercel-cdn-cache-control')).toBe(kept)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('leads nobody to /2027 while the year report is not on sale', async () => {
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    served.mockResolvedValue({
      calendar: 'calendar_year',
      couple: 'couple_ask',
      daily: 'daily_year',
      year_top: 'year_price',
    })
    const { body } = await ask()
    expect(body.data.cards).toEqual({
      calendar: 'calendar_today',
      couple: 'couple_ask',
      daily: 'daily_today',
      year_top: 'year_none',
    })
  })

  it('answers with today’s cards when the store breaks or knows only a part', async () => {
    served.mockRejectedValue(new Error('away'))
    expect((await ask()).body.data.cards).toEqual(FIRST)
    served.mockResolvedValue({ couple: 'couple_ask' })
    expect((await ask()).body.data.cards).toEqual({ ...FIRST, couple: 'couple_ask' })
  })

  it('never hands the kept list itself to a page', async () => {
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    const kept = { calendar: 'calendar_year', couple: 'couple_today', daily: 'daily_today' }
    served.mockResolvedValue(kept)
    await ask()
    expect(kept.calendar).toBe('calendar_year')
  })
})
