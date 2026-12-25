/**
 * /fortune 과 /fortune/[animal] — 영어 관사와 쉬운 풀이(사이트 점검 FX-09 후속).
 *
 * 'Your week as a Ox' → 'an Ox'. 같은 띠의 날엔 오행 문장이 겹치지 않고, 'Yin Wood Ox' 옆
 * 'Earth sign' 이 왜 다른지 한 줄로 푼다. 날짜는 주입(결정론) — 2026-12-17 = 乙丑(소의 날).
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/app/fortune/fortuneToday', () => ({
  fortuneToday: async () => ({
    now: new Date('2026-12-17T17:00:00Z'),
    locale: 'en',
    zone: { timeZone: 'America/New_York', source: 'default' },
    ymd: { y: 2026, m: 12, d: 17 },
  }),
}))
vi.mock('@/components/fortune/FortuneZoneSync', () => ({ default: () => null }))
vi.mock('@/components/seo/JsonLd', () => ({ JsonLd: () => null }))

import FortuneIndexPage from '@/app/fortune/page'
import ZodiacFortunePage from '@/app/fortune/[animal]/page'

async function renderAnimal(slug: string) {
  const el = await ZodiacFortunePage({ params: Promise.resolve({ animal: slug }) })
  return render(el)
}

describe('/fortune', () => {
  it('"내 띠 찾기" 아래에서 띠는 1월 1일이 아니라 입춘에 바뀐다고 한 줄로 말한다', async () => {
    render(await FortuneIndexPage())
    expect(screen.getByText(/starts at Ipchun.*not on January 1/)).toBeTruthy()
  })
})

describe('/fortune/[animal]', () => {
  it('소: "Your week as an Ox" — "a Ox" 아님', async () => {
    await renderAnimal('ox')
    expect(screen.getByRole('heading', { name: 'Your week as an Ox' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('as a Ox')
  })

  it('말: "Your week as a Horse"', async () => {
    await renderAnimal('horse')
    expect(screen.getByRole('heading', { name: 'Your week as a Horse' })).toBeTruthy()
  })

  it('소의 날 × 소: 오행 문장이 겹치지 않고, 이름의 Wood 를 한 줄로 푼다', async () => {
    await renderAnimal('ox')
    const text = document.body.textContent ?? ''
    expect(text).toContain('Today is a Yin Wood Ox day')
    expect(text).not.toContain('the Ox is an Earth sign and the Ox')
    expect(text).toContain('Today’s animal is your own, an Earth sign')
    const note = document.querySelector('[data-day-layers-note]')
    expect(note?.textContent).toMatch(/^Why “Wood” in today’s name\?/)
  })
})
