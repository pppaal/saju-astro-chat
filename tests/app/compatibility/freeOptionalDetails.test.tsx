/**
 * /compatibility/free — 생일 둘이면 충분하다(페이지 판 2026-12-23, 문제 1 · 2 · 3).
 *
 *  - 출생 도시는 '선택'이라고 써 있는데, 두 도시를 목록에서 고르지 않으면 버튼이 꺼져 있었다.
 *  - 비운 칸은 서버에 비었다고 말하고(cityUnknownA/B), 결과에 무엇을 짐작하거나 뺐는지 적는다.
 *  - 성별을 고르지 않으면 말없이 남자로 보내지 않는다.
 *  - 로그인하지 않은 사람도 이 기기에 저장된 생일을 불러온다(서버에는 묻지 않는다).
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
  displayEn: 'Denver, Colorado, United States',
}

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: 'unauthenticated' }),
}))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))
vi.mock('@/hooks/calendar/useCitySearch', async () => {
  const R = await import('react')
  return {
    useCitySearch: () => {
      const [openSug, setOpenSug] = R.useState(true)
      return {
        suggestions: [DENVER],
        openSug,
        setOpenSug,
        handleCityInputChange: vi.fn(),
        handleCitySelect: (c: typeof DENVER) => ({ ...c, timezone: 'America/Denver' }),
      }
    },
  }
})

import FreeCompatibilityPage from '@/app/compatibility/free/page'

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
const sent = (url: string) => calls.filter((c) => c.url === url).map((c) => c.body)

beforeEach(() => {
  calls = []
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
      return { ok: false, status: 404, json: async () => ({}) }
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const field = (id: string) => document.getElementById(id) as HTMLInputElement & HTMLSelectElement
const set = (id: string, value: string) => fireEvent.change(field(id), { target: { value } })
const birthday = (p: 'cf-a' | 'cf-b', y: string, m: string, d: string) => {
  set(`${p}-date-year`, y)
  set(`${p}-date-month`, m)
  set(`${p}-date-day`, d)
}
const matchButton = () => screen.getByRole('button', { name: /See our match/ })
const twoBirthdays = () => {
  birthday('cf-a', '1992', '4', '8')
  birthday('cf-b', '1990', '11', '21')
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
    expect(field('cf-a-date-year').value).toBe('1992')
    expect(field('cf-b-date-year').value).toBe('1990')
  })

  it('한 사람 것만 비면 그 사람 이름으로 적는다 · 채운 쪽은 빠짐으로 보내지 않는다', async () => {
    render(<FreeCompatibilityPage />)
    twoBirthdays()
    set('cf-a-name', 'Mia')
    set('cf-b-name', 'Noah')
    set('cf-a-time', '09:30')
    set('cf-b-time', '18:15')
    set('cf-a-gender', 'female')
    set('cf-b-gender', 'male')
    set('cf-b-city', 'Denver')
    fireEvent.click(document.querySelector('#cf-b-city ~ [role="listbox"] button')!)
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
    for (const p of ['cf-a', 'cf-b']) {
      set(`${p}-time`, '09:30')
      set(`${p}-gender`, 'female')
      set(`${p}-city`, 'Denver')
      fireEvent.click(document.querySelector(`#${p}-city ~ [role="listbox"] button`)!)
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
    fireEvent.click(screen.getAllByRole('button', { name: 'Load saved info' })[1])
    fireEvent.click(screen.getByRole('button', { name: 'My info' }))
    expect(field('cf-b-name').value).toBe('Mia')
    expect(field('cf-b-date-year').value).toBe('1992')
    expect(field('cf-b-time').value).toBe('09:30')
    expect(field('cf-b-gender').value).toBe('female')
    expect(calls.filter((c) => c.url.startsWith('/api/me/'))).toEqual([])
  })

  it('빈 "Unknown time" 칸은 밝은 카드 위 밝은 상자다(어두운 상자는 체크된 것처럼 보인다)', () => {
    render(<FreeCompatibilityPage />)
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes).toHaveLength(2)
    for (const box of boxes) expect(box.className).toContain('[color-scheme:light]')
  })
})
