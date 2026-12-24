import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import TeamClient from '@/app/admin/team/TeamClient'
import type { TeamNumbers } from '@/lib/team/numbers'
import { TEAM_CHECKS, teamState, type TeamCheck, type TeamData } from '@/lib/team/state'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function fetchOnce(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
}

const NOT_CHECKED = Object.fromEntries(TEAM_CHECKS.map((c) => [c, 'not_checked'])) as Record<
  TeamCheck,
  'not_checked'
>

/** 지어낸 숫자. */
const NUMBERS: TeamNumbers = {
  visitors: { yesterday: 31, last7: 211, last28: 1011 },
  results: { yesterday: 12, last7: 82, last28: 402 },
  signups: { yesterday: 0, last7: 5, last28: 25 },
  checkouts: { yesterday: 0, last7: 3, last28: 13 },
  buyers: { yesterday: 0, last7: 1, last28: 4 },
}
const answer = (over: Partial<TeamNumbers> = {}): { data: TeamData } => {
  const numbers = { ...NUMBERS, ...over }
  return {
    data: {
      day: '2027-01-09',
      numbers,
      counting: { since: '2027-01-02', days: 9 },
      state: teamState({ numbers, checks: NOT_CHECKED, countedAllDay: true }),
    },
  }
}

/** 화면의 다섯 줄 — [이름, 숫자]. */
const rows = () =>
  screen
    .getAllByRole('term')
    .map((dt) => [dt.textContent, within(dt.parentElement!).getByRole('definition').textContent])

beforeEach(() => mockFetch.mockReset())

describe('TeamClient', () => {
  it('shows the five numbers side by side, and the other times without asking again', async () => {
    fetchOnce(answer())
    render(<TeamClient />)
    expect(screen.getByRole('status')).toHaveTextContent('불러오는 중')
    await screen.findByText('오늘까지 7일')
    expect(rows()).toEqual([
      ['온 사람', '약 211명'],
      ['무료 결과를 본 사람', '약 82명'],
      ['가입한 사람', '5명'],
      ['결제 창을 연 사람', '3명'],
      ['산 사람', '1명'],
    ])
    fireEvent.click(screen.getByRole('button', { name: '어제' }))
    expect(screen.getByText('어제 하루 (1월 9일)')).toBeInTheDocument()
    expect(rows().map((r) => r[1])).toEqual(['약 31명', '약 12명', '0명', '0명', '0명'])
    fireEvent.click(screen.getByRole('button', { name: '28일' }))
    expect(rows()[0][1]).toBe('약 1,011명')
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('says that it only looks, since when it counts, and what it does not check yet', async () => {
    fetchOnce(answer())
    const { container } = render(<TeamClient />)
    await screen.findByText('고장 신호는 없어요.')
    const text = container.textContent!
    expect(text).toContain('지금은 보기만 해요. 아직 아무것도 바꾸지 않아요.')
    expect(text).toContain('1월 2일부터 새로 세고 있어요.')
    expect(text).toContain('28일은 쌓여야 해요. 오늘이 9일째예요.')
    expect(text).toContain('화면이 열리는지')
    expect(text).not.toMatch(/%|잘 돌아가/)
  })

  it('a number that was not read says so, in every period', async () => {
    fetchOnce(answer({ buyers: null }))
    render(<TeamClient />)
    await screen.findByText('지금은 알 수 없어요.')
    for (const name of ['어제', '7일', '28일']) {
      fireEvent.click(screen.getByRole('button', { name }))
      expect(rows()[4]).toEqual(['산 사람', '못 읽었어요'])
    }
  })

  it('a day with visitors and no result is told as a fault', async () => {
    fetchOnce(answer({ results: { yesterday: 0, last7: 40, last28: 200 } }))
    render(<TeamClient />)
    await screen.findByText('고장이 있어요.')
    expect(screen.getByText(/무료 결과를 본 사람이 한 명도 없어요/)).toBeInTheDocument()
  })

  it('nothing counted at all: no table of zeros, and the owner is asked to open the site', async () => {
    const none = { yesterday: 0, last7: 0, last28: 0 }
    fetchOnce(
      answer({ visitors: none, results: none, signups: none, checkouts: none, buyers: none })
    )
    render(<TeamClient />)
    await screen.findByText('아직 센 사람이 없어요.')
    expect(screen.queryAllByRole('term')).toEqual([])
    expect(screen.getByText('사이트가 열리는지 직접 한번 봐 주세요.')).toBeInTheDocument()
    expect(screen.queryByText(/고장 신호는 없어요|잘 돌아가/)).toBeNull()
  })

  it('a failed load says so and loads again on a press', async () => {
    fetchOnce({ error: { code: 'INTERNAL_ERROR' } }, 500)
    render(<TeamClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('AI 팀 숫자를 불러오지 못했어요.')
    expect(screen.queryAllByRole('term')).toEqual([])
    fetchOnce(answer())
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    await waitFor(() => expect(rows()).toHaveLength(5))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('an answer without the numbers is a failure, not an empty page', async () => {
    fetchOnce({ data: { day: '2027-01-09', numbers: {}, state: { state: 'working' } } })
    render(<TeamClient />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
