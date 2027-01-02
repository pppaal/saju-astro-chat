import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import SocialClient from '@/app/admin/social/SocialClient'
import ToonPanel from '@/app/admin/social/ToonPanel'
import type { LookedToon } from '@/app/admin/social/toonLook'
import { socialDayKey } from '@/lib/social/dayKey'
import type { ExtraView, ToonDayView, ToonView } from '@/lib/social/toon/pipeline/day'

// 만화 칸 — 그날의 만화 그림, 단추 두 개, 상태. 스위치가 꺼져 있으면 아무것도 보이지 않는다.

const mockFetch = global.fetch as ReturnType<typeof vi.fn>
const TODAY = socialDayKey()

const comic = (over: Partial<ToonView> = {}): ToonView => ({
  id: 'ig-sky',
  on: 'instagram',
  series: 'sky',
  title: 'Mercury did nothing',
  caption: 'It was the printer.',
  tags: ['#comic'],
  pictures: [0, 1, 2].map((i) => `/api/social/toon/${TODAY}/ig-sky/${i}`),
  state: 'waiting',
  ...over,
})
const day = (over: Partial<ToonDayView> = {}): ToonDayView => ({
  date: TODAY,
  mode: 'hold',
  start: TODAY,
  day: 1,
  autoPublish: true,
  runsOver: false,
  comics: [comic()],
  extras: [],
  ...over,
})
const card: ExtraView = {
  id: 'th-card',
  on: 'threads',
  kind: 'product',
  label: 'product_year',
  caption: 'Somebody born on a rainy Tuesday.\n\nWho made this: an AI wrote it.',
  picture: `/api/social/toon/${TODAY}/th-card/0`,
  state: 'waiting',
}
const text: ExtraView = {
  id: 'th-text',
  on: 'threads',
  kind: 'text',
  label: 'text_moon',
  caption: 'The moon is half full tonight.',
  state: 'planned',
}
const reply = (toons: ToonDayView | null, ok = true) => ({
  ok,
  status: ok ? 200 : 500,
  json: async () => ({ data: { toons } }),
})
const show = () => {
  const props = { onDate: vi.fn(), onMakeNew: vi.fn() }
  render(<ToonPanel date={TODAY} refresh={0} making={false} {...props} />)
  return props
}

beforeEach(() => mockFetch.mockReset())

describe('ToonPanel', () => {
  it('shows every picture of the comic, its state and its text', async () => {
    mockFetch.mockResolvedValue(reply(day()))
    show()
    const box = await screen.findByRole('group', { name: 'Mercury did nothing 그림 3장' })
    expect(within(box).getAllByRole('img')).toHaveLength(3)
    expect(screen.getByText('기다리는 중')).toBeTruthy()
    expect(screen.getByText(/It was the printer\./)).toBeTruthy()
    expect(screen.getByText(/첫 일주일 만화는 저절로 올라가요\. 새로 만든 만화는/)).toBeTruthy()
  })

  it.each([
    ['올려도 돼요', 'ok', 'planned', '올릴 예정'],
    ['빼기', 'drop', 'dropped', '뺐어요'],
  ] as const)('%s sends the answer and shows the new state', async (label, choice, state, text) => {
    mockFetch.mockResolvedValueOnce(reply(day()))
    show()
    const button = await screen.findByRole('button', { name: label })
    mockFetch.mockResolvedValueOnce(reply(day({ comics: [comic({ state, choice })] })))
    fireEvent.click(button)
    expect(await screen.findByText(text)).toBeTruthy()
    const [url, init] = mockFetch.mock.calls[1]
    expect(url).toBe('/api/admin/social/toons')
    expect(JSON.parse(init.body)).toEqual({ date: TODAY, id: 'ig-sky', choice })
  })

  it.each([
    ['waiting', ['올려도 돼요', '빼기']],
    // What goes out by itself needs no yes, so nothing asks for one.
    ['planned', ['빼기']],
    ['dropped', ['올려도 돼요']],
  ] as const)('%s: only the answers that change something', async (state, answers) => {
    mockFetch.mockResolvedValue(reply(day({ comics: [comic({ state })] })))
    show()
    const box = (await screen.findAllByRole('article'))[0]
    expect(
      within(box)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(answers)
  })

  it('a failed save is said, and the state stays', async () => {
    mockFetch.mockResolvedValueOnce(reply(day()))
    show()
    const button = await screen.findByRole('button', { name: '올려도 돼요' })
    mockFetch.mockResolvedValueOnce(reply(null, false))
    fireEvent.click(button)
    // said inside the card he touched, also to a screen reader
    const said = await screen.findByRole('alert')
    expect(said.textContent).toBe('저장하지 못했어요. 다시 눌러 주세요.')
    expect(said.closest('article')).toBe(screen.getByText('기다리는 중').closest('article'))
    mockFetch.mockResolvedValueOnce(reply(day({ comics: [comic({ state: 'planned' })] })))
    fireEvent.click(button)
    expect(await screen.findByText('올릴 예정')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('a failed reading of another day can be tried again', async () => {
    mockFetch.mockResolvedValueOnce(reply(day()))
    const props = { onDate: vi.fn(), onMakeNew: vi.fn(), making: false, date: TODAY }
    const { rerender } = render(<ToonPanel refresh={0} {...props} />)
    await screen.findByText('기다리는 중')
    mockFetch.mockResolvedValueOnce(reply(null, false))
    rerender(<ToonPanel refresh={1} {...props} />)
    const again = await screen.findByRole('button', { name: '다시 읽기' })
    mockFetch.mockResolvedValueOnce(reply(day({ comics: [comic({ state: 'planned' })] })))
    fireEvent.click(again)
    expect(await screen.findByText('올릴 예정')).toBeTruthy()
    expect(screen.queryByText('만화를 불러오지 못했어요.')).toBeNull()
  })

  it('the picture for the Story can be looked at, too', async () => {
    const story = `/api/social/toon/${TODAY}/ig-sky/story`
    mockFetch.mockResolvedValue(reply(day({ comics: [comic({ story })] })))
    show()
    const link = await screen.findByRole('link', { name: '스토리 그림 보기' })
    expect(link.getAttribute('href')).toBe(story)
  })

  it('a posted comic has no buttons any more, only the link and "not on Threads"', async () => {
    mockFetch.mockResolvedValue(
      reply(day({ comics: [comic({ state: 'posted', url: 'https://instagram.com/p/x' })] }))
    )
    show()
    expect(await screen.findByText('올라감')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '올려도 돼요' })).toBeNull()
    expect(screen.getByRole('link', { name: '올라간 글 보기' }).getAttribute('href')).toBe(
      'https://instagram.com/p/x'
    )
    expect(screen.getByRole('button', { name: '쓰레드에는 빼기' })).toBeTruthy()
  })

  it('new comics for places he emptied', async () => {
    mockFetch.mockResolvedValue(
      reply(day({ comics: [comic({ state: 'dropped', choice: 'drop' })] }))
    )
    const props = show()
    fireEvent.click(await screen.findByRole('button', { name: '빈자리에 새 만화 만들기' }))
    expect(props.onMakeNew).toHaveBeenCalled()
  })

  it.each([
    [{ start: '2099-01-04', day: null, comics: [] }, /1월 4일부터 나가요/],
    [{ autoPublish: false }, /자동 게시가 꺼져 있어서/],
    [{ mode: 'auto' as const, comics: [comic({ state: 'planned' })] }, /싫은 만화만 빼 주세요/],
    [{ mode: 'auto' as const }, /새로 만든 만화는 "올려도 돼요"를 눌러야/],
    [{ comics: [] }, /아직 없어요/],
    [{ comics: [], runsOver: true }, /오늘 만화를 만들지 못했어요/],
    [{ date: '2026-01-05', comics: [], runsOver: true }, /이 날은 만화가 없었어요/],
  ])('says how things stand: %j', async (over, text) => {
    mockFetch.mockResolvedValue(reply(day(over)))
    show()
    expect(await screen.findByText(text)).toBeTruthy()
  })

  describe('what the AI saw in the pictures', () => {
    const looked = (over: Partial<LookedToon>): ToonDayView => day({ comics: [comic(over)] })
    it('released by the AI: said at the comic and above, and it can still be taken out', async () => {
      mockFetch.mockResolvedValue(
        reply(looked({ state: 'planned', look: { ok: true, faults: [], at: '' } }))
      )
      show()
      expect(await screen.findByText('AI가 그림을 보고 괜찮아서 올려요.')).toBeTruthy()
      expect(screen.getByText(/^AI가 그림을 보고 괜찮은 만화는 저절로/)).toBeTruthy()
      expect(screen.getByRole('button', { name: '빼기' })).toHaveProperty('disabled', false)
    })

    it('good, but it waits for the tap: no word of going out by itself', async () => {
      mockFetch.mockResolvedValue(reply(looked({ look: { ok: true, faults: [], at: '' } })))
      show()
      expect(await screen.findByText('AI가 그림을 봤는데 괜찮았어요.')).toBeTruthy()
      expect(screen.getByText(/새로 만든 만화는 "올려도 돼요"를 눌러야/)).toBeTruthy()
    })

    it('refused: says what is wrong, and a person may still allow it', async () => {
      const look = { ok: false, faults: ['not_readable' as const, 'wrong_figure' as const], at: '' }
      mockFetch.mockResolvedValue(reply(looked({ look })))
      show()
      expect(
        await screen.findByText(
          'AI가 그림을 봤어요: 글자가 잘 안 읽혀요, 글과 다른 동물이나 카드가 있어요.'
        )
      ).toBeTruthy()
      expect(screen.getByRole('button', { name: '올려도 돼요' })).toHaveProperty('disabled', false)
    })
  })

  describe('the example card and the written post', () => {
    it('stand beside the comics with picture, whole text, place and state', async () => {
      mockFetch.mockResolvedValue(reply(day({ extras: [card, text] })))
      show()
      const shown = within(await screen.findByRole('article', { name: '2027 예시 그림' }))
      expect(shown.getByRole('img').getAttribute('src')).toBe(card.picture)
      expect(shown.getByText(/an AI wrote it\./)).toBeTruthy()
      expect(shown.getByText('한국 시각 밤 10시쯤')).toBeTruthy()
      expect(shown.getByText('기다리는 중')).toBeTruthy()
      const written = within(screen.getByRole('article', { name: '달 짧은 글' }))
      expect(written.queryByRole('img')).toBeNull()
      expect(written.getByText('한국 시각 아침 6시쯤')).toBeTruthy()
      expect(written.getByText('올릴 예정')).toBeTruthy()
    })

    it('the comics of Threads move back by one place when the card is there', async () => {
      const comics = [comic({ id: 'th', on: 'threads' })]
      mockFetch.mockResolvedValue(reply(day({ comics, extras: [card] })))
      show()
      expect(await screen.findByText('한국 시각 밤 12시, 새벽 2시, 아침 10시쯤')).toBeTruthy()
    })

    it('can be refused', async () => {
      mockFetch.mockResolvedValueOnce(reply(day({ comics: [], extras: [text] })))
      show()
      const button = await screen.findByRole('button', { name: '빼기' })
      mockFetch.mockResolvedValueOnce(
        reply(day({ comics: [], extras: [{ ...text, state: 'dropped', choice: 'drop' }] }))
      )
      fireEvent.click(button)
      expect(await screen.findByText('뺐어요')).toBeTruthy()
      const body = JSON.parse(mockFetch.mock.calls[1][1].body)
      expect(body).toEqual({ date: TODAY, id: 'th-text', choice: 'drop' })
    })

    it('posted: a link, no button', async () => {
      const url = 'https://threads.net/@x/post/1'
      mockFetch.mockResolvedValue(
        reply(day({ comics: [], extras: [{ ...text, state: 'posted', url }] }))
      )
      show()
      expect(
        (await screen.findByRole('link', { name: '올라간 글 보기' })).getAttribute('href')
      ).toBe(url)
      expect(screen.queryByRole('button', { name: /빼기|올려도 돼요/ })).toBeNull()
    })

    it('are shown although the comics are switched off', async () => {
      mockFetch.mockResolvedValue(reply(day({ mode: null, day: null, comics: [], extras: [text] })))
      show()
      expect(await screen.findByRole('article', { name: '달 짧은 글' })).toBeTruthy()
    })
  })

  it('switch off and no comics: nothing is shown', async () => {
    mockFetch.mockResolvedValue(reply(day({ mode: null, day: null, comics: [] })))
    show()
    await waitFor(() => expect(mockFetch).toHaveBeenCalled())
    expect(screen.queryByLabelText('만화')).toBeNull()
  })
})

describe('SocialClient', () => {
  const serve = (drafts: unknown[], toons: ToonDayView) =>
    mockFetch.mockImplementation(async (url: string) => {
      const path = String(url).split('?')[0]
      if (path === '/api/admin/social/toons') return reply(toons)
      const data =
        path === '/api/admin/social/drafts'
          ? { drafts, dates: [], publishConfigured: [], autoPublish: [] }
          : {}
      return { ok: true, status: 200, json: async () => ({ data }) }
    })
  const draft = (over: object) => ({
    id: 'd',
    date: TODAY,
    locale: 'en',
    category: 'astrology',
    cardName: 'c',
    cardImage: '/x.jpg',
    isReversed: false,
    hook: 'An old hook',
    variants: [],
    status: 'pending',
    createdAt: '',
    updatedAt: '',
    ...over,
  })

  it('comics are only in their own part, not in the list of old drafts', async () => {
    serve([draft({ toon: { comic: 'x', on: 'instagram', series: 'sky', pictures: 3 } })], day())
    render(<SocialClient />)
    expect(await screen.findByText('기다리는 중')).toBeTruthy()
    expect(await screen.findByText('이 날은 만화만 나가요. 위의 만화 칸을 봐 주세요.')).toBeTruthy()
    expect(screen.queryByText('An old hook')).toBeNull()
  })
})
