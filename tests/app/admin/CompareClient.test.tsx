import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import CompareClient from '@/app/admin/counselor-compare/CompareClient'
import type { CompareView, TalkView } from '@/lib/admin/counselorCompare/view'

// 상담사 비교 화면: 버튼 하나, 질문마다 답 하나 읽기, 돈이 아깝지 않은지 고르기.

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const talk = (over: Partial<TalkView> = {}): TalkView => ({
  id: 'D01',
  who: '지안 (여, 1991년 3월 30일 21:05, 서울)',
  askedOn: '2026년 12월 30일',
  say: '옮기는 게 나을까요?',
  answers: { 가: 'open' },
  ...over,
})
const DONE: TalkView['answers'] = { 가: 'done' }
const view = (over: Partial<CompareView> = {}): CompareView => ({
  talks: [talk()],
  done: 0,
  running: 0,
  all: 5,
  spentUsd: 0,
  maxUsd: 2,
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
  it('asks nothing just because it is open, names the limit, and starts with one press', async () => {
    mockFetch.mockResolvedValue(ok({ compare: view() }))
    render(<CompareClient />)
    const button = await screen.findByRole('button', { name: '답 5개 받기' })
    expect(screen.getByText(/저절로 받아요.*2달러를 넘기 전/)).toBeInTheDocument()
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
    fireEvent.click(screen.getByRole('button', { name: '답 5개 받기' }))
    await act(() => vi.advanceTimersByTimeAsync(5100))
    expect(posts()).toEqual([{ action: 'start' }, { action: 'next' }])

    mockFetch.mockResolvedValue(
      ok({
        compare: view({ done: 5, more: false, spentUsd: 1.4, talks: [talk({ answers: DONE })] }),
      })
    )
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(screen.getByText('답을 다 받았어요. 아래에서 읽고 골라 주세요.')).toBeInTheDocument()
    const calls = mockFetch.mock.calls.length
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    expect(mockFetch.mock.calls.length).toBe(calls)
  })

  it.each([
    ['limit', /2달러에 닿기 전에 멈췄어요/],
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

  it('opens an answer only when it is there', async () => {
    const talks = [talk(), talk({ id: 'D02', answers: { 가: 'running' } })]
    mockFetch.mockResolvedValue(ok({ compare: view({ done: 1, running: 1, more: false, talks }) }))
    render(<CompareClient />)
    expect(await screen.findByRole('button', { name: '답이 아직 없어요' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '받는 중' })).toBeDisabled()
  })

  it('shows the one answer on a tap and keeps the choice, which can be changed', async () => {
    let choice: TalkView['choice']
    mockFetch.mockImplementation(async (url?: string, init?: RequestInit) => {
      if (url?.includes('talk='))
        return ok({ answers: { 가: { text: '**옮기세요.**\n\n봄이 나아요.', next: ['언제요?'] } } })
      if (init?.method === 'POST') choice = { good: JSON.parse(String(init.body)).good }
      return ok({
        compare: view({
          done: 5,
          more: false,
          talks: [talk({ answers: DONE, choice }), talk({ id: 'D02', answers: DONE })],
        }),
      })
    })
    render(<CompareClient />)
    fireEvent.click((await screen.findAllByRole('button', { name: '답 읽기' }))[0])
    const answer = await screen.findByRole('article', { name: '질문 1의 답' })
    expect(within(answer).getByText('옮기세요.')).toBeInTheDocument()
    expect(within(answer).getByText('언제요?')).toBeInTheDocument()

    const worth = within(answer).getByRole('group', { name: '돈이 아깝지 않은 답이에요?' })
    const yes = within(worth).getByRole('button', { name: '네' })
    const no = within(worth).getByRole('button', { name: '아니요' })
    expect([yes, no].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false'])
    fireEvent.click(yes)
    expect(await screen.findByText('저장했어요.')).toBeInTheDocument()
    expect([yes, no].map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
    expect(screen.getByText('골랐어요')).toBeInTheDocument()
    expect(
      screen.getByText('질문 2개 중에 1개를 골랐어요. 돈이 아깝지 않은 답은 1개예요.')
    ).toBeInTheDocument()

    fireEvent.click(no)
    await screen.findByText('질문 2개 중에 1개를 골랐어요. 돈이 아깝지 않은 답은 0개예요.')
    expect([yes, no].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
    expect(posts()).toEqual([
      { action: 'choose', talk: 'D01', good: ['가'] },
      { action: 'choose', talk: 'D01', good: [] },
    ])
  })

  it('says it when a single answer cannot be read, and tries again on the next tap', async () => {
    let down = true
    mockFetch.mockImplementation(async (url?: string) => {
      if (!url?.includes('talk='))
        return ok({ compare: view({ done: 5, more: false, talks: [talk({ answers: DONE })] }) })
      return ok({ answers: down ? {} : { 가: { text: '봄이요.', next: [] } } })
    })
    render(<CompareClient />)
    fireEvent.click(await screen.findByRole('button', { name: '답 읽기' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('답을 불러오지 못했어요')
    down = false
    fireEvent.click(screen.getByRole('button', { name: '답 읽기' }))
    expect(await screen.findByText('봄이요.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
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
