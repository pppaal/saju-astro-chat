// The page "매출 AI" in every state. All numbers are MADE UP (salesView.fixture.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import AuditClient from '@/app/admin/audit/AuditClient'
import SalesClient from '@/app/admin/sales/SalesClient'
import { CARD_NAME } from '@/lib/sales/cards'
import {
  AI_ACTOR,
  SALES_AUDIT,
  SALES_PRODUCTS,
  SALES_STEPS,
  SALES_WINDOWS,
  SITE_STEPS,
  type Count,
  type SalesReport,
  type SalesView,
} from '@/lib/sales/types'
import { firstDay, PLAN, report, saleWeek, state, storeAway, view } from './salesView.fixture'

const fetchMock = global.fetch as unknown as ReturnType<typeof vi.fn>

const ok = (data: SalesView) => ({ ok: true, status: 200, json: async () => ({ data }) })
const refused = (message: string) => ({
  ok: false,
  status: 400,
  json: async () => ({ error: { message } }),
})

/** The first answer is the page, the second the answer to the button. */
async function show(first: SalesView, answer?: unknown) {
  fetchMock.mockResolvedValueOnce(ok(first))
  if (answer instanceof Error) fetchMock.mockRejectedValueOnce(answer)
  else if (answer) fetchMock.mockResolvedValueOnce(answer)
  render(<SalesClient />)
  await screen.findByRole('region', { name: '판매와 방문자' })
}
const part = (name: string) => within(screen.getByRole('region', { name }))
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const sent = () => JSON.parse(String(fetchMock.mock.calls[1][1].body))

/** Every number of the site and the products replaced by one value. */
function allCounts(count: Count, over: Partial<SalesReport> = {}): SalesReport {
  const fill = <K extends string>(keys: readonly K[]) =>
    Object.fromEntries(keys.map((key) => [key, count])) as Record<K, Count>
  const perWindow = <T,>(make: () => T) =>
    Object.fromEntries(SALES_WINDOWS.map((key) => [key, make()])) as Record<
      (typeof SALES_WINDOWS)[number],
      T
    >
  return report({
    site: perWindow(() => fill(SITE_STEPS)),
    products: Object.fromEntries(
      SALES_PRODUCTS.map((product) => [product, perWindow(() => fill(SALES_STEPS))])
    ) as SalesReport['products'],
    ...over,
  })
}

beforeEach(() => {
  fetchMock.mockReset()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('reading the page', () => {
  it('says that it is counting, and shows no number before the answer', () => {
    fetchMock.mockReturnValueOnce(new Promise(() => undefined))
    render(<SalesClient />)
    expect(screen.getByText('숫자를 세고 있어요…')).toBeInTheDocument()
    expect(screen.queryByText(/0건/)).not.toBeInTheDocument()
  })

  it('says that reading failed and that this does not mean zero', async () => {
    fetchMock.mockResolvedValueOnce(refused('boom'))
    render(<SalesClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '화면을 읽지 못했어요. 숫자가 0이라는 뜻이 아니에요.'
    )
    expect(screen.queryByText('boom')).not.toBeInTheDocument()
  })

  it('keeps the old numbers when reading again fails, and says so', async () => {
    await show(view(), new Error('offline'))
    press('새로고침')
    expect(await screen.findByRole('alert')).toHaveTextContent('아래는 조금 전 숫자예요.')
    expect(part('판매와 방문자').getByText('약 138명')).toBeInTheDocument()
  })
})

describe('a normal week without a sale', () => {
  it('has the parts in the agreed order', async () => {
    await show(view())
    expect(screen.getAllByRole('region').map((el) => el.getAttribute('aria-label'))).toEqual([
      '판매와 방문자',
      'AI의 분석',
      '상품 다섯 개',
      'AI가 바꾼 것',
      '더 큰 일 제안',
      '켜고 끄기',
    ])
  })

  it('puts sales, the goal and visitors side by side', async () => {
    await show(view())
    const top = part('판매와 방문자')
    expect(top.getByText('0건')).toBeInTheDocument()
    expect(top.getByText('목표는 1건이에요')).toBeInTheDocument()
    expect(top.getByText('약 138명')).toBeInTheDocument()
    expect(top.getByText('그 전 7일 약 121명')).toBeInTheDocument()
    expect(top.getByText('판매 없이 26일이 지났어요.')).toBeInTheDocument()
    expect(
      top.getByText(/손님 200명 중 1명이 산다고 치면.*안 팔릴 확률이 50%예요/)
    ).toBeInTheDocument()
  })

  it('never turns different numbers into "so many left" or a promise', async () => {
    await show(view())
    expect(document.body.textContent).not.toMatch(/남았|남은|부족|더 오면|곧 팔/)
  })

  it('names the leak in words and marks its number in the table', async () => {
    await show(view())
    const products = part('상품 다섯 개')
    expect(products.getByText('막힌 곳: 유료 버튼')).toBeInTheDocument()
    expect(
      products.getByText('무료 결과를 본 사람 96명, 유료 버튼을 누른 사람 4명')
    ).toBeInTheDocument()
    expect(products.getByText('막힌 곳: 로그인 창')).toBeInTheDocument()
    expect(products.getByText('로그인 창을 본 사람 36명, 로그인한 사람 6명')).toBeInTheDocument()
    expect(products.getByText('눈에 띄게 막힌 곳은 없어요.')).toBeInTheDocument()
    const year = products.getAllByRole('row', { name: /^2027 리포트/ })[0]
    expect(within(year).getByText('4').className).toContain('text-rose-800')
    expect(within(year).getByText('96').className).not.toContain('rose')
  })

  it('does not guess when too few people came to a step', async () => {
    await show(view())
    expect(
      part('상품 다섯 개').getByText('아직 몰라요. 크레딧이 모자란 사람이 6명이라 적어요.')
    ).toBeInTheDocument()
  })

  it('tells "nobody came to this step" from "counted since a short time"', async () => {
    const base = report()
    const counts = { ...base.products.couple, last28: { ...base.products.couple.last28 } }
    counts.last28.no_credits = 0
    await show(
      view({
        report: report({
          products: { ...base.products, couple: counts },
          leaks: {
            ...base.leaks,
            tarot: { kind: 'few', at: 'signin', from: 0 },
            couple: { kind: 'few', at: 'checkout', from: 0 },
          },
        }),
      })
    )
    const products = part('상품 다섯 개')
    expect(products.getByText('아직 몰라요. 크레딧이 모자란 사람이 없었어요.')).toBeInTheDocument()
    expect(products.getByText('아직 몰라요. 세기 시작한 지 얼마 안 됐어요.')).toBeInTheDocument()
    expect(products.queryByText(/사람이 0명/)).not.toBeInTheDocument()
  })

  it('a card that is not counted yet has words instead of 0', async () => {
    const base = report()
    await show(
      view({
        report: report({
          cards: { ...base.cards, calendar_year: { shown: 'new', pressed: 'new' } },
        }),
      })
    )
    expect(
      part('AI가 바꾼 것').getByText('본 사람과 누른 사람은 아직 세는 중이에요.')
    ).toBeInTheDocument()
  })

  it('writes a word, not 0, for a step that does not exist or is counted since a short time', async () => {
    await show(view())
    const products = part('상품 다섯 개')
    const counselor = products.getAllByRole('row', { name: /^상담사/ })[0]
    expect(within(counselor).getAllByRole('cell')[1]).toHaveTextContent('–')
    const tarot = products.getAllByRole('row', { name: /^타로/ })[0]
    expect(within(tarot).getAllByRole('cell')[1]).toHaveTextContent('아직')
    expect(products.getByText(/–는 그 상품에 없는 칸이에요/)).toBeInTheDocument()
  })

  it('shows all steps of one product in the fold', async () => {
    await show(view())
    press('상담사')
    const rows = part('상품 다섯 개')
    expect(rows.getByRole('row', { name: /^로그인 창을 본 사람 9 9 9 36$/ })).toBeInTheDocument()
  })

  it('says when buttons were dead inside the window, without the word in the numbers', async () => {
    await show(view())
    expect(
      part('상품 다섯 개').getByText(
        /1월 1일에 8시간쯤 사이트 버튼이 안 눌렸어요. 그래서 지난 28일/
      )
    ).toBeInTheDocument()
    expect(part('판매와 방문자').queryByText(/버튼이 안 눌렸어요/)).not.toBeInTheDocument()
  })

  it('shows what the AI says and what it picked', async () => {
    await show(view())
    const analysis = part('AI의 분석')
    expect(analysis.getByText(PLAN.stuck)).toBeInTheDocument()
    expect(analysis.getByText(PLAN.week)).toBeInTheDocument()
    expect(
      analysis.getByText('캘린더 결과 아래: ‘2027 미리보기 카드’로 바꿨어요.')
    ).toBeInTheDocument()
  })

  it('says that the picked card was taken back', async () => {
    const [change] = state().changes
    const undone = { ...change, undoneAt: '2027-01-25T07:00:00.000Z' }
    await show(view({ state: state({ changes: [undone] }) }))
    expect(
      part('AI의 분석').getByText('캘린더 결과 아래: ‘2027 미리보기 카드’로 바꿨다가 되돌렸어요.')
    ).toBeInTheDocument()
  })

  it('says when code wrote a part instead of the AI', async () => {
    await show(view({ state: state({ plan: { ...PLAN, fromCode: ['analysis', 'proposal'] } }) }))
    expect(part('AI의 분석').getByText(/확인을 통과하지 못해서 뺐어요/)).toBeInTheDocument()
    expect(part('더 큰 일 제안').getByText(/이 글은 프로그램이 썼어요/)).toBeInTheDocument()
  })

  it('says when the text is older than a week, because a failed Monday leaves the old one', async () => {
    const old = { ...PLAN, at: '2027-01-15T06:10:00.000Z' }
    await show(view({ state: state({ plan: old }) }))
    expect(part('AI의 분석').getByText(/오래된 글이에요/)).toBeInTheDocument()
    cleanup()
    await show(view())
    expect(part('AI의 분석').queryByText(/오래된 글이에요/)).not.toBeInTheDocument()
  })

  it('says when the daily look has not come for two days', async () => {
    await show(
      view({ state: state({ lastRun: { at: '2027-01-23T06:10:00.000Z', outcome: 'looked' } }) })
    )
    expect(screen.getByText(/하루에 한 번 봐야 하는데 멈춰 있어요/)).toBeInTheDocument()
  })
})

describe('the other states', () => {
  it('a sale happened: the goal is reached, and where it came from', async () => {
    await show(saleWeek())
    const top = part('판매와 방문자')
    expect(top.getByText('1건')).toBeInTheDocument()
    expect(top.getByText('목표 1건을 채웠어요')).toBeInTheDocument()
    expect(top.getByText('$9.99')).toBeInTheDocument()
    expect(top.getByText('팔린 곳: 2027 리포트 1건')).toBeInTheDocument()
    expect(top.queryByText(/안 팔릴 확률/)).not.toBeInTheDocument()
  })

  it('a sale whose product is unknown is named as unknown', async () => {
    const base = saleWeek().report
    await show(
      view({
        report: {
          ...base,
          products: report().products,
          unknownSales: { ...base.unknownSales, last7: 1, last28: 1 },
        },
      })
    )
    expect(part('판매와 방문자').getByText('팔린 곳: 어디서 왔는지 모름 1건')).toBeInTheDocument()
    expect(
      part('상품 다섯 개').getByText(/어느 상품인지 모르는 판매가 1건 더 있어요/)
    ).toBeInTheDocument()
  })

  it('never run yet: says when it will think, shows no undo and no proposal', async () => {
    await show(firstDay())
    expect(screen.getByText('AI가 아직 한 번도 안 봤어요.')).toBeInTheDocument()
    expect(part('AI의 분석').getByText(/아직 분석한 적이 없어요/)).toBeInTheDocument()
    expect(part('AI가 바꾼 것').getByText(/아직 바꾼 게 없어요/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /되돌리기/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '더 큰 일 제안' })).not.toBeInTheDocument()
    expect(part('상품 다섯 개').getAllByText(/어디서 막히는지 몰라요/)).toHaveLength(1)
    expect(screen.getByRole('button', { name: '지금 분석하기' })).toBeEnabled()
  })

  it('no visitors: asks to look whether the site opens', async () => {
    await show(view({ report: allCounts(0) }))
    expect(part('판매와 방문자').getByText('그 전 7일 0명')).toBeInTheDocument()
    expect(part('판매와 방문자').getByText(/사이트가 열리는지/)).toBeInTheDocument()
    expect(part('판매와 방문자').queryByText(/안 팔릴 확률/)).not.toBeInTheDocument()
    expect(
      part('상품 다섯 개').getByText('지난 28일에 온 사람이 없어서 보여 줄 숫자가 없어요.')
    ).toBeInTheDocument()
  })

  it('numbers that could not be read are never shown as 0', async () => {
    await show(
      view({
        report: allCounts('unread', {
          daysWithoutSale: 'unread',
          noSaleChance: 'unread',
          leaks: Object.fromEntries(
            SALES_PRODUCTS.map((product) => [product, { kind: 'unread' }])
          ) as SalesReport['leaks'],
        }),
      })
    )
    const top = screen.getByRole('region', { name: '판매와 방문자' })
    expect(within(top).getAllByText('못 읽음')).toHaveLength(6)
    expect(within(top).getByText('0건이라는 뜻이 아니에요.')).toBeInTheDocument()
    expect(top.textContent).not.toMatch(/0명|\$0/)
    expect(part('상품 다섯 개').getAllByText('못 읽은 숫자가 있어서 말할 수 없어요.')).toHaveLength(
      5
    )
  })

  it('store away: says so, keeps the numbers, and offers no button that cannot work', async () => {
    await show(storeAway())
    expect(screen.getByText('기록을 둔 곳이 지금 답하지 않아요.')).toBeInTheDocument()
    expect(part('판매와 방문자').getByText('약 138명')).toBeInTheDocument()
    expect(screen.getAllByRole('region')).toHaveLength(2)
    expect(
      screen.queryByRole('button', { name: /분석하기|멈추기|다시 켜기|되돌리기/ })
    ).not.toBeInTheDocument()
  })

  it('switched off in the settings: says how to switch it on, no switches here', async () => {
    await show(view({ mode: 'off' }))
    expect(screen.getByText('사이트 설정에서 꺼져 있어요.')).toBeInTheDocument()
    expect(screen.getByText(/SALES_AI를 지우고/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '켜고 끄기' })).not.toBeInTheDocument()
  })

  it('money limit: names the limit that is full, and that counting goes on', async () => {
    const lastRun = { at: '2027-01-26T06:10:20.000Z', outcome: 'no_money' as const }
    await show(view({ state: state({ lastRun }), spentUsd: { day: 0, month: 4.6 } }))
    expect(
      part('AI의 분석').getByText(/이번 달 AI에 쓸 돈 \$5가 거의 다 찼어요/)
    ).toBeInTheDocument()
    expect(part('AI의 분석').getByText(PLAN.stuck)).toBeInTheDocument()
  })

  it('money limit of the day', async () => {
    const lastRun = { at: '2027-01-26T06:10:20.000Z', outcome: 'no_money' as const }
    await show(view({ state: state({ lastRun }), spentUsd: { day: 1.8, month: 1.9 } }))
    expect(part('AI의 분석').getByText(/오늘 AI에 쓸 돈 \$2가 거의 다 찼어요/)).toBeInTheDocument()
  })
})

describe('the buttons', () => {
  it('undo sends the id and shows the answer where it was pressed', async () => {
    const [change, older] = state().changes
    const undone = { ...change, undoneAt: '2027-01-26T08:30:00.000Z' }
    await show(
      view(),
      ok(
        view({
          state: state({
            cards: { calendar: 'calendar_today', couple: 'couple_today', daily: 'daily_today' },
            changes: [undone, older],
          }),
        })
      )
    )
    press('캘린더 결과 아래 되돌리기')
    expect(await screen.findByRole('status')).toHaveTextContent(
      '되돌렸어요. 손님 화면에는 몇 분 안에 바뀌어요.'
    )
    expect(sent()).toEqual({ action: 'undo', id: 'c2' })
    expect(screen.queryByRole('button', { name: /되돌리기/ })).not.toBeInTheDocument()
    expect(screen.getByText('(1월 26일에 되돌림)')).toBeInTheDocument()
  })

  it('only the card that stands now can be undone', async () => {
    await show(view())
    expect(screen.getAllByRole('button', { name: /되돌리기/ })).toHaveLength(1)
    expect(part('AI가 바꾼 것').getByText('지난 기록 1개')).toBeInTheDocument()
  })

  it('after an undo, the change before it stands again and can be undone too', async () => {
    const [first] = state().changes
    const second = {
      ...first,
      id: 'c3',
      from: first.to,
      to: 'calendar_ask' as const,
      undoneAt: '2027-01-26T08:30:00.000Z',
    }
    await show(view({ state: state({ changes: [second, first] }) }), ok(view()))
    press('캘린더 결과 아래 되돌리기')
    await screen.findByRole('status')
    expect(sent()).toEqual({ action: 'undo', id: 'c2' })
  })

  it.each([
    ['moved_on', '그 뒤에 또 바뀌어서 이건 되돌릴 수 없어요.'],
    ['not_found', '이 기록을 찾지 못했어요.'],
    ['not_saved', '저장이 안 돼서 아무것도 바뀌지 않았어요.'],
    ['something the page does not know', '하지 못했어요.'],
  ])('undo refused with %s: says why in plain words', async (code, words) => {
    await show(view(), refused(code))
    press('캘린더 결과 아래 되돌리기')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(words)
    expect(alert).not.toHaveTextContent(code)
  })

  it('analyze: waits with a word, blocks the other buttons, then shows the new view', async () => {
    let answer: (value: unknown) => void = () => undefined
    fetchMock.mockResolvedValueOnce(ok(firstDay()))
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    render(<SalesClient />)
    fireEvent.click(await screen.findByRole('button', { name: '지금 분석하기' }))
    expect(screen.getByRole('button', { name: '분석하는 중…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '멈추기' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '새로고침' })).toBeDisabled()
    expect(sent()).toEqual({ action: 'analyze' })
    answer(ok(view({ state: state({ lastRun: { at: PLAN.at, outcome: 'thought' } }) })))
    expect(await screen.findByText('분석이 끝났어요.')).toBeInTheDocument()
    expect(part('AI의 분석').getByText(PLAN.stuck)).toBeInTheDocument()
  })

  it('analyze without money or with a failed answer does not say it is done', async () => {
    const lastRun = { at: PLAN.at, outcome: 'ai_failed' as const }
    await show(view(), ok(view({ state: state({ lastRun }) })))
    press('지금 분석하기')
    expect(await screen.findByRole('alert')).toHaveTextContent('AI가 답을 끝내지 못했어요.')
    expect(screen.queryByText('분석이 끝났어요.')).not.toBeInTheDocument()
    expect(screen.getAllByText(/AI가 답을 끝내지 못했어요/)).toHaveLength(1)
  })

  it('analyze with a broken connection says that it may still be going', async () => {
    await show(view(), new Error('Failed to fetch'))
    press('지금 분석하기')
    expect(await screen.findByRole('alert')).toHaveTextContent('분석은 계속되고 있을 수 있어요.')
  })

  it('analyze while another run is going', async () => {
    await show(view(), refused('locked'))
    press('지금 분석하기')
    expect(await screen.findByRole('alert')).toHaveTextContent('지금 다른 분석이 돌고 있어요.')
  })

  it('stop, and start again: the answer stays although the button changes', async () => {
    await show(view(), ok(view({ mode: 'stopped' })))
    press('멈추기')
    expect(await screen.findByRole('status')).toHaveTextContent('멈췄어요.')
    expect(sent()).toEqual({ action: 'stop' })
    expect(screen.getByText('멈춰 있어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '지금 분석하기' })).not.toBeInTheDocument()

    fetchMock.mockResolvedValueOnce(ok(view()))
    press('다시 켜기')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('다시 켰어요.'))
    expect(JSON.parse(String(fetchMock.mock.calls[2][1].body))).toEqual({ action: 'start' })
    expect(screen.getByRole('button', { name: '지금 분석하기' })).toBeEnabled()
  })

  it('while stopped, the page says that visitors see the first cards', async () => {
    await show(view({ mode: 'stopped' }))
    expect(part('AI가 바꾼 것').getByText(/지금은 손님에게 원래 카드가 보이고/)).toBeInTheDocument()
  })
})

describe('the proposal', () => {
  const clipboard = (writeText: () => Promise<void>) => {
    const spy = vi.fn(writeText)
    vi.stubGlobal('navigator', { clipboard: { writeText: spy } })
    return spy
  }

  it('copies the whole text, also while only its start is shown', async () => {
    const writeText = clipboard(async () => undefined)
    await show(view())
    expect(screen.getByRole('button', { name: '다 읽기' })).toBeInTheDocument()
    press('복사하기')
    expect(await screen.findByText('복사했어요.')).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith(PLAN.proposal)
  })

  it('says how to copy by hand when the phone refuses', async () => {
    clipboard(async () => {
      throw new Error('denied')
    })
    await show(view())
    press('복사하기')
    expect(await screen.findByRole('alert')).toHaveTextContent('글을 길게 눌러 복사해 주세요.')
  })

  it('opens the whole text', async () => {
    await show(view())
    press('다 읽기')
    expect(screen.queryByRole('button', { name: '다 읽기' })).not.toBeInTheDocument()
  })
})

describe('the log of admin actions', () => {
  it('names what the sales AI did, and which card for which', async () => {
    const line = (
      id: string,
      action: string,
      metadata: unknown,
      adminEmail = 'admin@example.com'
    ) => ({
      id,
      createdAt: '2027-01-25T06:12:00.000Z',
      adminEmail,
      action,
      targetType: 'sales_card',
      targetId: 'calendar',
      metadata,
      success: true,
      errorMessage: null,
    })
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          rangeDays: 30,
          totalLogs: 4,
          actionBreakdown: [],
          recentLogs: [
            line(
              'a',
              SALES_AUDIT.change,
              { changeId: 'c2', from: 'calendar_today', to: 'calendar_year' },
              AI_ACTOR.email
            ),
            line('b', SALES_AUDIT.undo, {
              changeId: 'c2',
              from: 'nothing known',
              to: 'calendar_year',
            }),
            line('c', SALES_AUDIT.stop, {}),
            line('d', SALES_AUDIT.start, null),
          ],
        },
      }),
    })
    render(<AuditClient />)
    expect(await screen.findByText('매출 AI가 카드 바꿈')).toBeInTheDocument()
    expect(
      screen.getByText(`${CARD_NAME.calendar_today} → ${CARD_NAME.calendar_year}`)
    ).toBeInTheDocument()
    expect(screen.getByText('매출 AI 카드 되돌림')).toBeInTheDocument()
    expect(screen.getByText('매출 AI 멈춤')).toBeInTheDocument()
    expect(screen.getByText('매출 AI 다시 켬')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/undefined|nothing known/)
  })
})
