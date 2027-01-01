import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import CompareClient from '@/app/admin/counselor-compare/CompareClient'
import type { CompareView, TalkView } from '@/lib/admin/counselorCompare/view'

// 상담사 비교 화면: 버튼 하나, 온 답 읽기, 고르기, 다 고른 뒤의 결과.

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const talk = (over: Partial<TalkView> = {}): TalkView => ({
  id: 'D01',
  who: '지안 (여, 1991년 3월 30일 21:05, 서울)',
  askedOn: '2026년 12월 30일',
  say: '옮기는 게 나을까요?',
  answers: { 가: 'open', 나: 'open', 다: 'open' },
  ...over,
})
const DONE: TalkView['answers'] = { 가: 'done', 나: 'done', 다: 'done' }
const view = (over: Partial<CompareView> = {}): CompareView => ({
  talks: [talk()],
  done: 0,
  running: 0,
  all: 3,
  spentUsd: 0,
  maxUsd: 12,
  more: true,
  ...over,
})
const ok = (data: object) => ({ ok: true, status: 200, json: async () => ({ data }) })
const posts = () =>
  mockFetch.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([, init]) => JSON.parse(init.body))

beforeEach(() => mockFetch.mockReset())
afterEach(() => vi.useRealTimers())

describe('CompareClient', () => {
  it('asks nothing just because it is open, says the price, and starts with one press', async () => {
    mockFetch.mockResolvedValue(ok({ compare: view() }))
    render(<CompareClient />)
    const button = await screen.findByRole('button', { name: '답 3개 받기' })
    expect(screen.getByText(/저절로 받아요.*8달러쯤 나가고, 12달러를 넘기 전/)).toBeInTheDocument()
    expect(posts()).toEqual([])
    fireEvent.click(button)
    await waitFor(() => expect(posts()).toEqual([{ action: 'start' }]))
    expect(await screen.findByText(/답을 받고 있어요/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /받기$/ })).toBeNull()
  })

  it('keeps asking for the next ones until all are there', async () => {
    vi.useFakeTimers()
    mockFetch.mockResolvedValue(ok({ compare: view() }))
    render(<CompareClient />)
    await act(() => vi.advanceTimersByTimeAsync(10))
    fireEvent.click(screen.getByRole('button', { name: '답 3개 받기' }))
    await act(() => vi.advanceTimersByTimeAsync(5100))
    expect(posts()).toEqual([{ action: 'start' }, { action: 'next' }])

    mockFetch.mockResolvedValue(
      ok({
        compare: view({ done: 3, more: false, spentUsd: 0.9, talks: [talk({ answers: DONE })] }),
      })
    )
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(screen.getByText('답을 다 받았어요. 아래에서 읽고 골라 주세요.')).toBeInTheDocument()
    const calls = mockFetch.mock.calls.length
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    expect(mockFetch.mock.calls.length).toBe(calls)
  })

  it.each([
    ['limit', /12달러에 닿기 전에 멈췄어요/],
    ['Your credit balance is too low', /API 잔액이 모자라요/],
    ['{"type":"overloaded_error"}', /지금 바빠요/],
    ['lost', /중간에 끊겼어요/],
  ])('says why it stopped: %s', async (stop, text) => {
    mockFetch.mockResolvedValue(ok({ compare: view({ stop, spentUsd: 1, more: false }) }))
    render(<CompareClient />)
    expect(await screen.findByText(text)).toBeInTheDocument()
    // Nothing more can come after the limit.
    expect(Boolean(screen.queryByRole('button', { name: '못 받은 답 이어서 받기' }))).toBe(
      stop !== 'limit'
    )
  })

  it('shows an answer on a tap and keeps the choice', async () => {
    const ready = view({ done: 3, more: false, talks: [talk({ answers: DONE })] })
    mockFetch.mockImplementation(async (url?: string) =>
      url?.includes('talk=')
        ? ok({ answers: { 나: { text: '**옮기세요.**\n\n봄이 나아요.', next: ['언제요?'] } } })
        : ok({ compare: ready })
    )
    render(<CompareClient />)
    fireEvent.click((await screen.findAllByRole('button', { name: '답 나' }))[0])
    const answer = await screen.findByRole('article', { name: '답 나' })
    expect(within(answer).getByText('옮기세요.')).toBeInTheDocument()
    expect(within(answer).getByText('언제요?')).toBeInTheDocument()

    const save = screen.getByRole('button', { name: '질문 1 저장' })
    expect(save).toBeDisabled()
    const best = screen.getByRole('group', { name: '어느 답이 제일 좋았어요?' })
    fireEvent.click(within(best).getByRole('button', { name: '나' }))
    const good = screen.getByRole('group', { name: /돈이 아깝지 않은 답은요/ })
    fireEvent.click(within(good).getByRole('button', { name: '하나도 없어요' }))
    fireEvent.click(save)
    expect(await screen.findByText('저장했어요.')).toBeInTheDocument()
    expect(posts()).toEqual([{ action: 'choose', talk: 'D01', best: '나', good: [] }])
  })

  it('says it while a change is not saved, and shows the saved choice at the end', async () => {
    const saved = talk({ answers: DONE, choice: { best: '가', good: ['가'] } })
    mockFetch.mockResolvedValue(ok({ compare: view({ done: 3, more: false, talks: [saved] }) }))
    const { unmount } = render(<CompareClient />)
    const best = await screen.findByRole('group', { name: '어느 답이 제일 좋았어요?' })
    expect(screen.getByText('골랐어요')).toBeInTheDocument()
    fireEvent.click(within(best).getByRole('button', { name: '나' }))
    expect(screen.getByText('아직 저장하지 않았어요.')).toBeInTheDocument()
    expect(screen.queryByText('골랐어요')).toBeNull()
    fireEvent.click(within(best).getByRole('button', { name: '가' }))
    expect(screen.getByText('골랐어요')).toBeInTheDocument()
    unmount()

    const versions = { 가: 'e1', 나: 'a', 다: 'e0' } as const
    mockFetch.mockResolvedValue(
      ok({ compare: view({ done: 3, more: false, talks: [{ ...saved, versions }] }) })
    )
    render(<CompareClient />)
    const over = await screen.findByRole('group', { name: '어느 답이 제일 좋았어요?' })
    expect(within(over).getByRole('button', { name: '가' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: '질문 1 저장' })).toBeNull()
  })

  it('counts only the talks with a choice when the limit ended it early', async () => {
    const versions = { 가: 'e1', 나: 'a', 다: 'e0' } as const
    mockFetch.mockResolvedValue(
      ok({
        compare: view({
          done: 5,
          all: 6,
          more: false,
          stop: 'limit',
          talks: [
            talk({ answers: DONE, versions, choice: { best: '가', good: [] } }),
            talk({ id: 'D02', answers: { ...DONE, 다: 'open' }, versions }),
          ],
        }),
      })
    )
    render(<CompareClient />)
    const result = await screen.findByRole('region', { name: '고른 결과' })
    expect(within(result).getByText('답이 셋 다 온 질문 1개로 봤어요.')).toBeInTheDocument()
  })

  it('names the counselors and counts only at the end', async () => {
    const versions = { 가: 'e1', 나: 'a', 다: 'e0' } as const
    mockFetch.mockResolvedValue(
      ok({
        compare: view({
          done: 6,
          all: 6,
          more: false,
          talks: [
            talk({ answers: DONE, versions, choice: { best: '가', good: ['가', '나'] } }),
            talk({ id: 'D02', answers: DONE, versions, choice: { best: 'same', good: ['가'] } }),
          ],
        }),
      })
    )
    render(<CompareClient />)
    const result = await screen.findByRole('region', { name: '고른 결과' })
    const row = (name: RegExp) =>
      within(within(result).getByRole('row', { name }))
        .getAllByRole('cell')
        .map((c) => c.textContent)
    expect(row(/지금 상담사/)).toEqual(['0개', '1개'])
    expect(row(/규칙을 줄임/)).toEqual(['0개', '0개'])
    expect(row(/자료를 더함/)).toEqual(['1개', '2개'])
    expect(within(result).getByText('비슷하다고 한 질문: 1개')).toBeInTheDocument()
  })

  it('says it when the answers cannot be read', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: 'no_book' } }),
    })
    render(<CompareClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('답을 읽지 못했어요')
  })
})
