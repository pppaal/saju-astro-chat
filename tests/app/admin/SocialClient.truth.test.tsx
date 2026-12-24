/**
 * 소셜 화면은 일어난 일만 말한다.
 *
 * 불러오지 못한 날은 "글이 없어요"가 아니고, 저장·승인·반려가 안 됐으면 안 됐다고 말하며,
 * 적던 글은 사라지지 않는다. 글을 올리기 전에는 한 번 묻고, 올라갔는지 모르면 다시 누르라고
 * 하지 않는다 — 다시 누르면 같은 글이 두 번 올라간다.
 */
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import SocialClient from '@/app/admin/social/SocialClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const TODAY = '2026-12-09'
const YESTERDAY = '2026-12-08'

const DRAFT = {
  id: 'd_1',
  date: TODAY,
  locale: 'en',
  category: 'tarot',
  cardName: 'The Star',
  cardImage: '',
  isReversed: false,
  hook: 'Hope is a practice',
  variants: [
    { platform: 'threads', caption: 'Threads text', hashtags: [] },
    { platform: 'instagram', caption: 'Instagram text', hashtags: [] },
  ],
  status: 'pending',
  createdAt: '2026-12-09T10:00:00.000Z',
  updatedAt: '2026-12-09T10:00:00.000Z',
}
type Draft = typeof DRAFT

const RUNNING = {
  readable: true,
  flags: {},
  effective: {
    threads: { paused: false, by: null, until: null },
    instagram: { paused: false, by: null, until: null },
    replies: { paused: false, by: null, until: null },
    drafts: { paused: false, by: null, until: null },
  },
}

const SUMMARY = {
  publishedPosts: 5,
  totalViews: 4200,
  totalLikes: 300,
  totalReplies: 12,
  totalReposts: 30,
  byCategory: {},
  best: null,
}

interface Answer {
  status?: number
  body?: unknown
  /** 답이 오지 않음(연결 끊김). */
  dead?: boolean
}
type Handler = (body: Record<string, unknown>, url: string) => Answer | Promise<Answer>

const ok = (data: unknown): Answer => ({ body: { success: true, data } })
const failed = (message: string, status = 500): Answer => ({
  status,
  body: { success: false, error: { code: 'INTERNAL_ERROR', message, status } },
})

/** 'GET /api/admin/social/drafts' 처럼 부르는 것마다 답을 정한다. */
let routes: Record<string, Handler>

function serve(extra: Record<string, Handler> = {}, drafts: unknown[] = [DRAFT]) {
  routes = {
    'GET /api/admin/social/drafts': () =>
      ok({
        drafts,
        dates: [TODAY, YESTERDAY],
        publishConfigured: ['threads', 'instagram'],
        autoPublish: ['en'],
      }),
    'GET /api/admin/social/pause': () => ok(RUNNING),
    'GET /api/admin/social/insights': () => ok({ summary: SUMMARY }),
    'GET /api/admin/social/comments': () =>
      ok({
        hidden: [],
        autoHide: { enabled: true, mode: 'on', dailyLimit: 50, today: 0, dayKey: TODAY },
      }),
    'GET /api/admin/social/shortkit': () =>
      ok({ date: TODAY, today: TODAY, days: [], bioLinks: null, items: [] }),
    'GET /api/admin/social/status': () => failed('not needed here'),
    ...extra,
  }
  mockFetch.mockImplementation(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).split('?')[0]}`
    const handler = routes[key]
    if (!handler) throw new Error(`no answer for ${key}`)
    const a = await handler(init?.body ? JSON.parse(String(init.body)) : {}, String(url))
    if (a.dead) throw new TypeError('Failed to fetch')
    const status = a.status ?? 200
    return { ok: status < 400, status, json: async () => a.body }
  })
}

const calls = (key: string) =>
  mockFetch.mock.calls
    .filter(([url, init]) => `${init?.method ?? 'GET'} ${String(url).split('?')[0]}` === key)
    .map(([url, init]) => ({
      url: String(url),
      body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
    }))

const PATCH = 'PATCH /api/admin/social/drafts/d_1'
const POST = 'POST /api/admin/social/publish/d_1'

/** 저장하면 저장된 초안을 돌려주는 서버. */
const saves: Record<string, Handler> = {
  [PATCH]: ({ date: _date, ...patch }) => ok({ draft: { ...DRAFT, ...patch } }),
}

const threadsBox = () => screen.findByRole('textbox', { name: '쓰레드 글' })
const button = (name: string) => screen.getByRole('button', { name })
const pickDay = (date: string) =>
  fireEvent.change(screen.getByLabelText('날짜'), { target: { value: date } })

describe('소셜 화면은 일어난 일만 말한다', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T15:00:00Z'))
    mockFetch.mockReset()
    window.confirm = vi.fn(() => true)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  describe('불러오기', () => {
    it('실패한 날은 "글이 없어요"가 아니고, 다시 부르면 글이 나온다', async () => {
      serve({ 'GET /api/admin/social/drafts': () => failed('drafts_load_failed', 503) })
      render(<SocialClient />)
      expect(await screen.findByText('12월 9일 글을 불러오지 못했어요.')).toBeInTheDocument()
      expect(screen.queryByText(/아직 글이 없어요/)).toBeNull()
      expect(document.body.textContent).not.toContain('drafts_load_failed')

      serve()
      const box = screen.getByText('12월 9일 글을 불러오지 못했어요.').closest('[role="alert"]')!
      fireEvent.click(box.querySelector('button')!)
      expect(await threadsBox()).toHaveValue('Threads text')
      expect(screen.queryByText('12월 9일 글을 불러오지 못했어요.')).toBeNull()
    })

    it('알아볼 수 없는 답도 "글이 없어요"가 아니다', async () => {
      serve({ 'GET /api/admin/social/drafts': () => ok({}) })
      render(<SocialClient />)
      expect(await screen.findByText('12월 9일 글을 불러오지 못했어요.')).toBeInTheDocument()
      expect(screen.queryByText(/아직 글이 없어요/)).toBeNull()
    })

    it('정말 비어 있는 날은 무엇을 누르면 되는지 말한다', async () => {
      serve({}, [])
      render(<SocialClient />)
      expect(await screen.findByText(/12월 9일에는 아직 글이 없어요/)).toHaveTextContent(
        '‘이 날짜 초안 생성’을 누르면 만들어요.'
      )
    })

    it('다른 날을 못 불러와도 앞 날짜의 글을 그 날 것처럼 남기지 않는다', async () => {
      serve()
      render(<SocialClient />)
      await threadsBox()
      serve({ 'GET /api/admin/social/drafts': () => failed('boom') })
      pickDay(YESTERDAY)
      expect(await screen.findByText('12월 8일 글을 불러오지 못했어요.')).toBeInTheDocument()
      expect(screen.queryByRole('textbox', { name: '쓰레드 글' })).toBeNull()
      // 날짜 단추는 남아 있어 돌아갈 수 있다.
      expect(button('12-09')).toBeInTheDocument()
    })

    it('성과와 자동화 상태가 실패하면 한 번만 말하고, 실패한 것만 다시 부른다', async () => {
      serve()
      render(<SocialClient />)
      const line = await screen.findByText('자동화 상태를 불러오지 못했어요.')
      const before = calls('GET /api/admin/social/insights').length
      fireEvent.click(line.closest('[role="alert"]')!.querySelector('button')!)
      await waitFor(() => expect(calls('GET /api/admin/social/status')).toHaveLength(2))
      expect(calls('GET /api/admin/social/insights')).toHaveLength(before)
    })
  })

  describe('저장 · 승인 · 반려', () => {
    it('저장이 안 되면 안 됐다고 말하고, 적은 글은 남는다', async () => {
      serve({ [PATCH]: () => failed('draft_save_failed', 503) })
      render(<SocialClient />)
      fireEvent.change(await threadsBox(), { target: { value: 'A better line' } })
      expect(screen.getByText('고친 글이 아직 저장되지 않았어요.')).toBeInTheDocument()

      fireEvent.click(button('편집 저장'))
      const alert = await screen.findByText(/^저장하지 못했어요\./)
      expect(alert).not.toHaveTextContent('save_failed')
      expect(screen.queryByText('저장했어요.')).toBeNull()
      expect(await threadsBox()).toHaveValue('A better line')
      expect(screen.getByText('고친 글이 아직 저장되지 않았어요.')).toBeInTheDocument()

      serve(saves)
      fireEvent.click(button('편집 저장'))
      expect(await screen.findByText('저장했어요.')).toBeInTheDocument()
      expect(screen.queryByText('고친 글이 아직 저장되지 않았어요.')).toBeNull()
      expect(await threadsBox()).toHaveValue('A better line')
      const sent = calls(PATCH).at(-1)!.body!
      expect(sent.date).toBe(TODAY)
      expect((sent.variants as Draft['variants']).map((v) => v.caption)).toEqual([
        'A better line',
        'Instagram text',
      ])
    })

    it('서버가 저장한 글을 돌려주지 않으면 저장된 것으로 보지 않는다', async () => {
      serve({ [PATCH]: () => ok({ draft: null }) })
      render(<SocialClient />)
      fireEvent.change(await threadsBox(), { target: { value: 'A better line' } })
      fireEvent.click(button('편집 저장'))
      expect(await screen.findByText(/^저장하지 못했어요\./)).toBeInTheDocument()
      expect(screen.getByText('고친 글이 아직 저장되지 않았어요.')).toBeInTheDocument()
    })

    it('적던 글은 날짜를 바꿨다 돌아와도, 다시 불러와도 남는다', async () => {
      serve()
      render(<SocialClient />)
      fireEvent.change(await threadsBox(), { target: { value: 'Half a thought' } })
      routes['GET /api/admin/social/drafts'] = (_b, url) =>
        ok({
          drafts: url.includes(TODAY) ? [DRAFT] : [],
          dates: [TODAY, YESTERDAY],
          publishConfigured: ['threads', 'instagram'],
          autoPublish: ['en'],
        })
      pickDay(YESTERDAY)
      expect(await screen.findByText(/12월 8일에는 아직 글이 없어요/)).toBeInTheDocument()
      pickDay(TODAY)
      expect(await threadsBox()).toHaveValue('Half a thought')
      expect(screen.getByText('고친 글이 아직 저장되지 않았어요.')).toBeInTheDocument()
    })

    it('고친 글이 있는 채로 승인하면 그 글부터 저장한다', async () => {
      serve(saves)
      render(<SocialClient />)
      fireEvent.change(await threadsBox(), { target: { value: 'A better line' } })
      fireEvent.click(button('승인'))
      expect(await screen.findByText('고친 글을 저장하고 승인했어요.')).toBeInTheDocument()
      const sent = calls(PATCH).map((c) => Object.keys(c.body!).sort())
      expect(sent).toEqual([
        ['date', 'variants'],
        ['date', 'status'],
      ])
    })

    it('승인이 안 되면 안 됐다고 말하고 "승인됨"으로 바꾸지 않는다', async () => {
      serve({ [PATCH]: () => failed('draft_not_found', 404) })
      render(<SocialClient />)
      await threadsBox()
      fireEvent.click(button('승인'))
      const alert = await screen.findByText(/^승인하지 못했어요\./)
      expect(alert).toHaveTextContent('이 글을 찾지 못했어요.')
      expect(screen.queryByText('승인됨')).toBeNull()
      expect(screen.getByText('검토 대기')).toBeInTheDocument()
    })

    it('반려가 안 되면 그 글이 아직 올라갈 수 있다고 말한다', async () => {
      serve({ [PATCH]: () => ({ dead: true }) })
      render(<SocialClient />)
      await screen.findByText(/저절로 올라가요/)
      fireEvent.click(button('반려'))
      const alert = await screen.findByText(/^반려하지 못했어요\./)
      expect(alert).toHaveTextContent('이 글은 아직 저절로 올라갈 수 있어요.')
      expect(screen.queryByText('반려됨')).toBeNull()

      serve(saves)
      fireEvent.click(button('반려'))
      expect(
        await screen.findByText('반려했어요. 이 글은 저절로 올라가지 않아요.')
      ).toBeInTheDocument()
      expect(screen.getByText('반려됨')).toBeInTheDocument()
    })

    it('누르고 다른 날짜로 옮긴 뒤 실패해도, 돌아오면 그 말이 남아 있다', async () => {
      let answer!: (a: Answer) => void
      serve({ [PATCH]: () => new Promise<Answer>((r) => (answer = r)) })
      render(<SocialClient />)
      await threadsBox()
      fireEvent.click(button('반려'))
      expect(button('반려 중…')).toBeDisabled()
      pickDay(YESTERDAY)
      await waitFor(() =>
        expect(calls('GET /api/admin/social/drafts').at(-1)!.url).toContain(YESTERDAY)
      )
      await act(async () => answer(failed('draft_save_failed', 503)))
      pickDay(TODAY)
      expect(await screen.findByText(/^반려하지 못했어요\./)).toBeInTheDocument()
    })

    it('직접 올린 글로 표시하면 저절로 올라가지 않는다고 말한다', async () => {
      serve(saves)
      render(<SocialClient />)
      await screen.findByText(/저절로 올라가요/)
      fireEvent.click(button('발행 완료 표시'))
      expect(
        await screen.findByText('올린 글로 표시했어요. 이 글은 저절로 올라가지 않아요.')
      ).toBeInTheDocument()
    })

    it('한 곳에 이미 올라간 글이면, 남은 곳에는 아직 올라갈 수 있다고 말한다', async () => {
      const half = {
        ...DRAFT,
        status: 'published',
        variants: [DRAFT.variants[0], { ...DRAFT.variants[1], externalId: 'ig_1' }],
      }
      serve({ [PATCH]: () => ok({ draft: half }) }, [half])
      render(<SocialClient />)
      await screen.findByText(/저절로 올라가요/)
      fireEvent.click(button('발행 완료 표시'))
      expect(await screen.findByText(/^올린 글로 표시했어요\./)).toHaveTextContent(
        '쓰레드에는 아직 저절로 올라갈 수 있어요. 막으려면 ‘반려’를 눌러 주세요.'
      )
    })
  })

  describe('지금 올리기', () => {
    const posted = {
      ...DRAFT,
      status: 'published',
      variants: DRAFT.variants.map((v) => ({ ...v, externalId: `x_${v.platform}` })),
    }

    it('한 번 묻는다 — 아니라고 하면 아무것도 보내지 않는다', async () => {
      serve({
        [POST]: () =>
          ok({
            draft: posted,
            results: [
              { ok: true, platform: 'instagram' },
              { ok: true, platform: 'threads' },
              { ok: false, platform: 'youtube', skipped: 'not_configured' },
            ],
            pausedWarning: null,
          }),
      })
      const confirm = vi.fn(() => false)
      window.confirm = confirm
      render(<SocialClient />)
      await threadsBox()
      fireEvent.click(button('지금 올리기'))
      expect(confirm).toHaveBeenCalledTimes(1)
      const question = (confirm.mock.calls as unknown as string[][])[0][0]
      expect(question).toContain('지금 바로 올릴까요?')
      expect(question).toContain('쓰레드, 인스타그램')
      expect(calls(POST)).toHaveLength(0)

      confirm.mockReturnValue(true)
      fireEvent.click(button('지금 올리기'))
      expect(await screen.findByText('인스타그램, 쓰레드에 올렸어요.')).toBeInTheDocument()
      expect(confirm).toHaveBeenCalledTimes(2)
      expect(calls(POST).map((c) => c.body)).toEqual([{ date: TODAY }])

      // 다 올라간 글은 묻지도 보내지도 않는다.
      fireEvent.click(button('지금 올리기'))
      expect(await screen.findByText('이미 올라간 글이에요.')).toBeInTheDocument()
      expect(confirm).toHaveBeenCalledTimes(2)
      expect(calls(POST)).toHaveLength(1)
    })

    it.each<[string, Answer]>([
      ['답이 없을 때', { dead: true }],
      ['시간이 다 돼 멈췄을 때', { status: 504, body: null }],
      [
        '플랫폼이 답하다 끊겼을 때',
        ok({
          draft: null,
          results: [
            { ok: false, platform: 'threads', error: 'publish: 500 upstream' },
            { ok: false, platform: 'instagram', error: 'socket', uncertain: true },
          ],
        }),
      ],
    ])('올라갔는지 모르면(%s) 다시 누르라고 하지 않는다', async (_when, answer) => {
      serve({ [POST]: () => answer })
      render(<SocialClient />)
      await threadsBox()
      const reads = calls('GET /api/admin/social/drafts').length
      fireEvent.click(button('지금 올리기'))
      const alert = await screen.findByText(/올라갔는지 알 수 없어요/)
      expect(alert).toHaveTextContent('확인하기 전에는 다시 누르지 마세요.')
      expect(alert.textContent).not.toMatch(/다시 눌러 주세요|다시 해 주세요|올렸어요/)
      expect(alert.textContent).not.toMatch(/publish|500|socket/)
      // 서버에 남은 기록을 다시 읽는다.
      await waitFor(() =>
        expect(calls('GET /api/admin/social/drafts').length).toBeGreaterThan(reads)
      )
    })

    it('한 곳만 실패하면 어디가 왜 안 됐는지 쉬운 말로 말한다', async () => {
      serve({
        [POST]: () =>
          ok({
            draft: DRAFT,
            results: [
              { ok: true, platform: 'instagram' },
              {
                ok: false,
                platform: 'threads',
                error:
                  'container: 400 {"error":{"message":"Error validating access token: Session has expired","code":190}}',
              },
            ],
          }),
      })
      render(<SocialClient />)
      await threadsBox()
      fireEvent.click(button('지금 올리기'))
      const alert = await screen.findByText(/인스타그램에 올렸어요/)
      expect(alert).toHaveTextContent('쓰레드에는 올리지 못했어요. 연결이 풀렸어요.')
      expect(alert.textContent).not.toMatch(/container|token|190|400/)
    })

    it('결과를 모르는 글은 카드에 그렇게 쓰고, 다시 올리려면 두 번 올라갈 수 있다고 묻는다', async () => {
      const unsure = {
        ...DRAFT,
        variants: [
          { ...DRAFT.variants[0], publishError: 'publish: 500 x', publishUncertain: true },
          { ...DRAFT.variants[1], externalId: 'ig_1', publishedUrl: 'https://example.test/p' },
        ],
      }
      serve({}, [unsure])
      const confirm = vi.fn(() => false)
      window.confirm = confirm
      render(<SocialClient />)
      expect(
        await screen.findByText(/올라갔는지 알 수 없어요\. 쓰레드 앱에서 확인해 주세요\./)
      ).toBeInTheDocument()
      expect(document.body.textContent).not.toContain('publish: 500')
      fireEvent.click(button('지금 올리기'))
      const question = (confirm.mock.calls as unknown as string[][])[0][0]
      expect(question).toContain('쓰레드에 이미 올라갔을 수 있는 글이에요.')
      expect(question).toContain('두 번 올라가요')
      expect(question).toContain('지금 바로 올릴까요?')
      expect(question).not.toContain('인스타그램')
      expect(calls(POST)).toHaveLength(0)

      // 그래도 올리겠다고 답하면, 그 곳은 물어봤다고 서버에 알린다.
      routes[POST] = () => ok({ draft: unsure, results: [{ ok: true, platform: 'threads' }] })
      confirm.mockReturnValue(true)
      fireEvent.click(button('지금 올리기'))
      expect(await screen.findByText('쓰레드에 올렸어요.')).toBeInTheDocument()
      expect(calls(POST).map((c) => c.body)).toEqual([{ date: TODAY, again: ['threads'] }])
    })

    it('화면을 연 뒤에 결과를 모르게 된 글은 서버가 막고, 카드가 그 사실을 보여 준다', async () => {
      const now = {
        ...DRAFT,
        variants: [
          { ...DRAFT.variants[0], publishError: 'publish: 503 x', publishUncertain: true },
          DRAFT.variants[1],
        ],
      }
      serve({
        [POST]: () =>
          ok({
            draft: now,
            results: [
              { ok: false, platform: 'threads', skipped: 'maybe_posted' },
              { ok: true, platform: 'instagram' },
            ],
          }),
      })
      const confirm = vi.fn(() => true)
      window.confirm = confirm
      render(<SocialClient />)
      await threadsBox()
      fireEvent.click(button('지금 올리기'))
      const alert = await screen.findByText(/인스타그램에 올렸어요/)
      expect(alert).toHaveTextContent(
        '쓰레드에는 올리지 못했어요. 이미 올라갔을 수 있어요. 앱에서 먼저 확인해 주세요.'
      )
      expect(alert.textContent).not.toMatch(/다시 눌러 주세요/)
      expect(calls(POST)[0].body).toEqual({ date: TODAY })
      // 이제 다시 누르면 두 번 올라갈 수 있다고 묻는다.
      confirm.mockReturnValue(false)
      fireEvent.click(button('지금 올리기'))
      const question = (confirm.mock.calls as unknown as string[][])[1][0]
      expect(question).toContain('쓰레드에 이미 올라갔을 수 있는 글이에요.')
    })

    it('고친 글을 저장하지 못하면 올리지 않는다', async () => {
      serve({ [PATCH]: () => failed('draft_save_failed', 503), [POST]: () => ok({ results: [] }) })
      render(<SocialClient />)
      fireEvent.change(await threadsBox(), { target: { value: 'A better line' } })
      fireEvent.click(button('지금 올리기'))
      expect(
        await screen.findByText(/^고친 글을 저장하지 못해서 올리지 않았어요\./)
      ).toBeInTheDocument()
      expect(calls(POST)).toHaveLength(0)
      expect(await threadsBox()).toHaveValue('A better line')
    })
  })

  describe('저절로 올라가는지 한 줄로 말한다', () => {
    it('켜져 있으면 반려해야 막힌다고 말한다', async () => {
      serve()
      render(<SocialClient />)
      expect(
        await screen.findByText(/승인하지 않아도 시간이 되면 저절로 올라가요/)
      ).toHaveTextContent('올리고 싶지 않은 글은 ‘반려’를 눌러 주세요.')
      expect(document.body.textContent).not.toContain('매일 아침')
    })

    it('두 곳 다 정지 중이면 그렇게, 지난 날짜면 올라가지 않는다고 말한다', async () => {
      const paused = { paused: true, by: 'all', until: null }
      serve({
        'GET /api/admin/social/pause': () =>
          ok({
            ...RUNNING,
            effective: { ...RUNNING.effective, threads: paused, instagram: paused },
          }),
      })
      render(<SocialClient />)
      expect(
        await screen.findByText(/지금은 정지 중이라 글이 저절로 올라가지 않아요/)
      ).toBeInTheDocument()
      pickDay(YESTERDAY)
      expect(
        await screen.findByText('지난 날짜의 글은 저절로 올라가지 않아요.')
      ).toBeInTheDocument()
    })

    it('꺼져 있으면 직접 올려야 한다고 말한다', async () => {
      serve({
        'GET /api/admin/social/drafts': () =>
          ok({ drafts: [DRAFT], dates: [], publishConfigured: ['threads'], autoPublish: [] }),
      })
      render(<SocialClient />)
      expect(
        await screen.findByText('지금은 글이 저절로 올라가지 않아요. 직접 올려야 해요.')
      ).toBeInTheDocument()
    })
  })

  describe('글 만들기와 숫자 새로고침', () => {
    const GENERATE = 'POST /api/admin/social/generate'
    const REFRESH = 'POST /api/admin/social/insights'

    it.each<[Answer, RegExp]>([
      [ok({ fill: { created: 3, missingSlots: [], mode: 'full' } }), /글 3개를 만들었어요\.$/],
      [
        ok({ fill: { created: 3, missingSlots: ['a', 'b'], mode: 'full' } }),
        /글 3개를 만들었어요\. 아직 2개가 비어 있어요\./,
      ],
      [ok({ fill: { created: 0, missingSlots: [], mode: 'full' } }), /이미 다 있어요/],
      [ok({ fill: { created: 0, missingSlots: ['a'], mode: 'off' } }), /AI가 쉬고 있어요/],
      [ok({ fill: null, skipped: 'locked' }), /다른 곳에서 12월 9일 글을 만드는 중/],
      [failed('generation_failed'), /글을 만들지 못했어요\. AI가 답하지 않았어요\./],
      [{ status: 504, body: null }, /글이 만들어졌는지 알 수 없어요/],
    ])('만든 만큼만 말한다 (%#)', async (answer, expected) => {
      serve({ [GENERATE]: () => answer })
      render(<SocialClient />)
      await threadsBox()
      fireEvent.click(button('이 날짜 초안 생성'))
      expect(await screen.findByText(expected)).toBeInTheDocument()
      expect(calls(GENERATE).map((c) => c.body)).toEqual([{ date: TODAY }])
      expect(document.body.textContent).not.toMatch(/generation_|locked|504/)
    })

    it.each<[Answer, RegExp, RegExp]>([
      [ok({ updated: 2, firstError: null }), /글 2개의 숫자를 새로 가져왔어요/, /못했어요/],
      [ok({ updated: 0, firstError: null }), /숫자를 가져올 글이 없어요/, /못했어요/],
      [
        ok({ updated: 0, firstError: 'Application does not have permission for this action' }),
        /조회수를 새로 가져오지 못했어요\. 숫자를 볼 권한이 없어요/,
        /가져올 글이 없어요|Application/,
      ],
      [
        ok({ updated: 2, firstError: '(#4) Application request limit reached' }),
        /글 2개만 새로 가져왔고, 나머지는 가져오지 못했어요/,
        /Application|limit/,
      ],
      [failed('threads_not_configured', 503), /쓰레드 연결 설정이 없어서/, /not_configured/],
    ])('숫자를 가져온 만큼만 말한다 (%#)', async (answer, expected, never) => {
      serve({ [REFRESH]: () => answer })
      render(<SocialClient />)
      await threadsBox()
      fireEvent.click(button('📊 조회수 새로고침'))
      const line = await screen.findByText(expected)
      expect(line.textContent).not.toMatch(never)
    })
  })
})
