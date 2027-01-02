/**
 * /compatibility/free — 생일 둘이면 충분하다(페이지 판 2026-12-23, 문제 1 · 2 · 3).
 *
 *  - 출생 도시는 '선택'이라고 써 있는데, 두 도시를 목록에서 고르지 않으면 버튼이 꺼져 있었다.
 *  - 비운 칸은 서버에 비었다고 말하고(cityUnknownA/B), 결과에 무엇을 짐작하거나 뺐는지 적는다.
 *  - 성별을 고르지 않으면 말없이 남자로 보내지 않는다.
 *  - 로그인하지 않은 사람도 이 기기에 저장된 생일을 불러온다(서버에는 묻지 않는다).
 *  - 새 모습(종이와 잉크): 머리글 · 메뉴 · 바닥글이 있고, 결과는 두 이름의 제목에서 시작한다.
 */
import React from 'react'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { buildCompatReport, type CompatReportInput } from '@/lib/compatibility/compatReport'

const DENVER = {
  name: 'Denver',
  country: 'US',
  lat: 39.74,
  lon: -104.99,
  region: 'Colorado',
  timezone: 'America/Denver',
  displayEn: 'Denver, Colorado, United States',
}

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: 'unauthenticated' }),
}))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))
vi.mock('@/lib/metrics/trackFunnelEvent', () => ({ trackFunnelEvent: vi.fn() }))
vi.mock('@/components/birth/paper/useCities', () => ({
  useCities: (typed: string) => ({
    cities: typed.trim().length > 1 ? [DENVER] : [],
    problem: null,
  }),
}))

import FreeCompatibilityPage from '@/app/compatibility/free/page'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'

// 지어낸 두 사람의 네 기둥(년 · 월 · 일 · 시) — 결과 화면이 실제 리포트 모양으로 그려지게.
const PILLARS: Record<string, [string, string][]> = {
  '1992-04-08': [
    ['壬', '申'],
    ['甲', '辰'],
    ['丁', '酉'],
    ['乙', '巳'],
  ],
  '1990-11-21': [
    ['庚', '午'],
    ['丁', '亥'],
    ['癸', '酉'],
    ['辛', '酉'],
  ],
}
const pillar = ([stem, branch]: [string, string]) => ({
  heavenlyStem: { name: stem },
  earthlyBranch: { name: branch },
})

type Call = { url: string; body: Record<string, unknown> }
let calls: Call[] = []
/** What /api/next-card answers with. null: it does not answer. */
let coupleCard: string | null = null
const sent = (url: string) => calls.filter((c) => c.url === url).map((c) => c.body)

beforeEach(() => {
  calls = []
  coupleCard = null
  localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown, init?: { body?: string }) => {
      const url = String(input)
      const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : {}
      calls.push({ url, body })
      const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ data }) })
      if (url === '/api/saju') {
        const [y, m, d, h] = PILLARS[String(body.birthDate)].map(pillar)
        return ok({ yearPillar: y, monthPillar: m, dayPillar: d, timePillar: h })
      }
      if (url === '/api/astrology') return ok({ chartData: null })
      if (url === '/api/compatibility/report') {
        return ok(buildCompatReport({ ...(body as unknown as CompatReportInput), lang: 'en' }))
      }
      if (url === '/api/next-card' && coupleCard) return ok({ cards: { couple: coupleCard } })
      return { ok: false, status: 404, json: async () => ({}) }
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

type Who = 'Person A' | 'Person B'
const of = (who: Who) => within(screen.getByRole('region', { name: who }))
const field = (who: Who, label: string) =>
  of(who).getByLabelText(label) as HTMLInputElement & HTMLSelectElement
const set = (who: Who, label: string, value: string) =>
  fireEvent.change(field(who, label), { target: { value } })
const birthday = (who: Who, y: string, m: string, d: string) => {
  set(who, 'Year', y)
  set(who, 'Birth month', m)
  set(who, 'Day', d)
}
const pickDenver = (who: Who) => {
  fireEvent.focus(field(who, 'City of birth'))
  set(who, 'City of birth', 'Denver')
  fireEvent.click(of(who).getByRole('option', { name: /Denver/ }))
}
const matchButton = () => screen.getByRole('button', { name: /See our match/ })
const twoBirthdays = () => {
  birthday('Person A', '1992', '4', '8')
  birthday('Person B', '1990', '11', '21')
}
const seeMatch = async () => {
  fireEvent.click(matchButton())
  await waitFor(() => expect(screen.getByText('Our match')).toBeTruthy())
}
const missing = () =>
  screen.queryByRole('region', { name: 'What we had to guess or leave out' }) as HTMLElement | null

describe('/compatibility/free — 생일 둘이면 충분하다', () => {
  it('두 생일만 넣어도 버튼이 켜지고 결과가 나온다', async () => {
    render(<FreeCompatibilityPage />)
    expect((matchButton() as HTMLButtonElement).disabled).toBe(true)
    twoBirthdays()
    expect((matchButton() as HTMLButtonElement).disabled).toBe(false)
    await seeMatch()
  })

  it('비운 도시 · 시각 · 성별을 서버에 비었다고 말한다(말없이 남자로 보내지 않는다)', async () => {
    render(<FreeCompatibilityPage />)
    twoBirthdays()
    await seeMatch()
    const [report] = sent('/api/compatibility/report')
    expect(report).toMatchObject({
      cityUnknownA: true,
      cityUnknownB: true,
      timeUnknownA: true,
      timeUnknownB: true,
      genderA: '',
      genderB: '',
    })
    expect(sent('/api/saju').map((b) => b.gender)).toEqual(['prefer_not', 'prefer_not'])
  })

  it('무엇을 짐작하거나 뺐는지 결과에 적고, 칸을 채우러 돌아갈 수 있다(넣은 값은 그대로)', async () => {
    render(<FreeCompatibilityPage />)
    twoBirthdays()
    await seeMatch()
    const note = missing()
    expect(note).not.toBeNull()
    expect(note!.textContent).toContain('Both birth times and cities')
    expect(note!.textContent).toContain('rising sign')
    expect(note!.textContent).toContain('men and women')

    fireEvent.click(within(note!).getByRole('button', { name: 'Add the missing details' }))
    expect(field('Person A', 'Year').value).toBe('1992')
    expect(field('Person B', 'Year').value).toBe('1990')
  })

  it('한 사람 것만 비면 그 사람 이름으로 적는다 · 채운 쪽은 빠짐으로 보내지 않는다', async () => {
    render(<FreeCompatibilityPage />)
    twoBirthdays()
    set('Person A', 'Name', 'Mia')
    set('Person B', 'Name', 'Noah')
    set('Person A', 'Birth time', '09:30')
    set('Person B', 'Birth time', '18:15')
    set('Person A', 'Gender', 'female')
    set('Person B', 'Gender', 'male')
    pickDenver('Person B')
    await seeMatch()

    const [report] = sent('/api/compatibility/report')
    expect(report).toMatchObject({ cityUnknownA: true, cityUnknownB: false, genderA: 'female' })
    expect(sent('/api/saju').map((b) => b.gender)).toEqual(['female', 'male'])
    const note = missing()!
    expect(note.textContent).toContain('Mia’s birth city')
    expect(note.textContent).not.toContain('Noah')
    expect(note.textContent).not.toContain('men and women')
  })

  it('다 채우면 안내가 없다', async () => {
    render(<FreeCompatibilityPage />)
    twoBirthdays()
    for (const who of ['Person A', 'Person B'] as const) {
      set(who, 'Birth time', '09:30')
      set(who, 'Gender', 'female')
      pickDenver(who)
    }
    await seeMatch()
    expect(missing()).toBeNull()
  })
})

describe('/compatibility/free — 폼', () => {
  it('비로그인도 이 기기에 저장된 생일을 불러온다 — 서버에는 묻지 않는다', async () => {
    localStorage.setItem(
      'destinypal:birthInfo:v1',
      JSON.stringify({
        name: 'Mia',
        birthDate: '1992-04-08',
        birthTime: '09:30',
        birthTimeUnknown: false,
        gender: 'female',
        savedAt: '2026-12-01T00:00:00.000Z',
      })
    )
    render(<FreeCompatibilityPage />)
    set('Person B', 'Someone you saved', 'me')
    expect(field('Person B', 'Name').value).toBe('Mia')
    expect(field('Person B', 'Year').value).toBe('1992')
    expect(field('Person B', 'Birth time').value).toBe('09:30')
    expect(field('Person B', 'Gender').value).toBe('female')
    expect(field('Person A', 'Name').value).toBe('')
    expect(calls.filter((c) => c.url.startsWith('/api/me/'))).toEqual([])
  })

  it('성별은 비워 둘 수 있고, 왜 묻는지 적는다', () => {
    render(<FreeCompatibilityPage />)
    twoBirthdays()
    expect(field('Person A', 'Gender').required).toBe(false)
    expect(of('Person A').getByText(/reads partners differently/)).toBeTruthy()
  })
})

describe('/compatibility/free — 새 모습', () => {
  const EMOJI = /(?![©®™])\p{Extended_Pictographic}|[✦♥]/u

  it('폼도 결과도 같은 머리글과 바닥글 안에 있고 그림 글자가 없다', async () => {
    const { container } = render(<FreeCompatibilityPage />)
    const look = () => {
      expect(screen.getByRole('banner')).toBeTruthy()
      expect(screen.getByRole('contentinfo')).toBeTruthy()
      expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([
        'Your compatibility, free right now',
      ])
      expect(container.textContent).not.toMatch(EMOJI)
    }
    look()
    twoBirthdays()
    await seeMatch()
    look()
  })

  it('결과는 두 이름에서 시작한다 — 버튼이 있던 저 아래가 아니라', async () => {
    render(<FreeCompatibilityPage />)
    twoBirthdays()
    set('Person A', 'Name', 'Mia')
    set('Person B', 'Name', 'Noah')
    await seeMatch()
    // The focus moves in an effect after the result is painted, so a slow machine needs a moment.
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 2, name: 'Mia and Noah' })
      )
    )
  })

  it('긴 막대가 좋은 쪽이다 — 충돌과 긴장 막대는 적은 정도라고 적는다', async () => {
    render(<FreeCompatibilityPage />)
    twoBirthdays()
    await seeMatch()
    expect(screen.getByText('Few clashes in saju')).toBeTruthy()
    expect(screen.queryByText('Saju Clash')).toBeNull()
  })

  it('상담사 링크는 두 사람을 싣고, 미리 부르지 않는다', async () => {
    render(<FreeCompatibilityPage />)
    twoBirthdays()
    await seeMatch()
    const href = screen.getByRole('link', { name: 'Ask the counselor' }).getAttribute('href')
    expect(href).toMatch(/^\/compatibility\/counselor\?persons=/)
  })
})

// 결과 다음의 한 걸음(components/site/NextCard.tsx) — 무엇이 설지는 다른 곳에서 정한다. 없으면 늘 있던 카드다.
describe('/compatibility/free — 결과 다음 카드', () => {
  const COUNSELOR = /^\/compatibility\/counselor\?persons=/
  const show = async (card: string | null) => {
    coupleCard = card
    await import('@/lib/sales/cards') // the words come later in the page; here they are ready
    vi.mocked(trackFunnel).mockClear()
    vi.mocked(trackFunnelEvent).mockClear()
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 5000 } as DOMRect)
    render(<FreeCompatibilityPage />)
    twoBirthdays()
    await seeMatch()
    await waitFor(() => expect(sent('/api/next-card')).toHaveLength(1))
  }
  const pressed = () =>
    vi.mocked(trackFunnelEvent).mock.calls.filter(([type]) => type === 'next_card_pressed')

  it('대답이 없으면 늘 있던 카드이고, 누름은 두 이름으로 센다', async () => {
    await show(null)
    fireEvent.click(screen.getByRole('link', { name: 'Ask the counselor' }))
    expect(trackFunnel).toHaveBeenCalledWith('compat_free.counselor_cta')
    expect(pressed()).toEqual([['next_card_pressed', { source: 'couple_today' }]])
  })

  it.each([
    ['couple_ask', 'Ask a question'],
    ['couple_start', 'Ask about the two of you'],
  ])('%s 도 두 사람을 싣고 상담사로 간다', async (card, button) => {
    await show(card)
    const link = await screen.findByRole('link', { name: button })
    expect(link.getAttribute('href')).toMatch(COUNSELOR)
    expect(screen.queryByRole('link', { name: 'Ask the counselor' })).toBeNull()
    // 결과의 다른 조각처럼 바로 아래 자식이라야 간격과 줄이 같다.
    expect(link.closest('section')!.parentElement).toBe(missing()!.parentElement)
    fireEvent.click(link)
    expect(trackFunnel).toHaveBeenCalledWith('compat_free.counselor_cta')
    expect(pressed()).toEqual([['next_card_pressed', { source: card }]])
  })

  it('2027 카드가 서도 상담사로 가는 길은 남고, 그 길은 카드의 누름이 아니다', async () => {
    await show('couple_year')
    const link = await screen.findByRole('link', { name: 'See your free preview' })
    expect(link.getAttribute('href')).toBe('/2027')
    const counselor = screen.getByRole('link', { name: 'Ask the counselor' })
    expect(counselor.getAttribute('href')).toMatch(COUNSELOR)
    fireEvent.click(counselor)
    expect(trackFunnel).toHaveBeenCalledWith('compat_free.counselor_cta')
    expect(pressed()).toEqual([])
    fireEvent.click(link)
    expect(pressed()).toEqual([['next_card_pressed', { source: 'couple_year' }]])
  })
})
