// The page "매출 AI" in every state. All numbers are MADE UP (salesView.fixture.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import AuditClient from '@/app/admin/audit/AuditClient'
import SalesClient from '@/app/admin/sales/SalesClient'
import { checkAnswer } from '@/lib/sales/answer'
import { CARD_NAME } from '@/lib/sales/cards'
import { salesFacts } from '@/lib/sales/prompt'
import {
  AI_ACTOR,
  SALES_AUDIT,
  SALES_PRODUCTS,
  SALES_STEPS,
  SALES_WINDOWS,
  SITE_STEPS,
  type Count,
  type Leak,
  type SalesAnswer,
  type SalesReport,
  type SalesView,
} from '@/lib/sales/types'
import { firstDay, PLAN, report, saleWeek, state, storeAway, view } from './salesView.fixture'

const fetchMock = global.fetch as unknown as ReturnType<typeof vi.fn>

const ok = (data: SalesAnswer) => ({ ok: true, status: 200, json: async () => ({ data }) })
/** What the other buttons answer with: what is kept, no numbers. */
const kept = (over: Partial<SalesView> = {}) => {
  const { report: _counted, ...store } = view(over)
  return ok(store)
}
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
      top.getByText(
        '이 정도 손님이면 하나도 안 팔리는 주가 100번에 50번쯤이에요. 그러니 이번 주만 보고는 아직 몰라요.'
      )
    ).toBeInTheDocument()
    expect(
      top.getByText('오늘(미국 날짜)은 지금까지 약 11명이 왔고, 판매는 0건이에요.')
    ).toBeInTheDocument()
  })

  it.each([
    [1, /100번에 한 번도 안 돼요/],
    [2, /100번에 2번쯤이에요\. 아래에서 막힌 곳을/],
    [98, /100번에 98번쯤이에요\. 그러니 이번 주만/],
    [99, /거의 늘 하나도 안 팔려요/],
  ])('a chance of %i percent is never told as 0 or as certain', async (noSaleChance, words) => {
    await show(view({ report: report({ noSaleChance }) }))
    const top = screen.getByRole('region', { name: '판매와 방문자' })
    expect(within(top).getByText(words)).toBeInTheDocument()
    expect(top.textContent).not.toMatch(/\b0%|100%|0번쯤/)
  })

  it('today’s sales could not be read: the visitors are still told', async () => {
    const base = report()
    const today = (over: object) =>
      view({ report: report({ site: { ...base.site, today: { ...base.site.today, ...over } } }) })
    await show(today({ sales: 'unread' }))
    expect(
      screen.getByText('오늘(미국 날짜)은 지금까지 약 11명이 왔어요. 판매 수는 못 읽었어요.')
    ).toBeInTheDocument()
    cleanup()
    await show(today({ sales: 1, visitors: 'unread' }))
    expect(
      screen.getByText('오늘(미국 날짜)은 지금까지 1건 팔렸어요. 온 사람 수는 못 읽었어요.')
    ).toBeInTheDocument()
  })

  it('never turns different numbers into "so many left" or a promise', async () => {
    await show(view())
    expect(document.body.textContent).not.toMatch(/남았|남은|부족|더 오면|곧 팔/)
  })

  it('names the leak in words and marks its number in the table', async () => {
    await show(view())
    const products = part('상품 다섯 개')
    expect(products.getByText('막힌 것 같은 곳: 다음 단계로 가기')).toBeInTheDocument()
    expect(
      products.getByText('무료 결과를 본 사람 96명, 다음 단계로 간 사람 4명')
    ).toBeInTheDocument()
    expect(products.getByText('막힌 것 같은 곳: 로그인 창')).toBeInTheDocument()
    expect(products.getByText('로그인 창을 본 사람 36명, 로그인한 사람 6명')).toBeInTheDocument()
    expect(products.getByText('눈에 띄게 막힌 곳은 없어요.')).toBeInTheDocument()
    const year = products.getAllByRole('row', { name: /^2027 리포트/ })[0]
    expect(within(year).getByText('4').className).toContain('text-rose-800')
    expect(within(year).getByText('96').className).not.toContain('rose')
  })

  it('does not guess when too few people came to a step', async () => {
    await show(view())
    expect(
      part('상품 다섯 개').getByText(
        '앞 단계는 괜찮아 보여요. 크레딧이 모자란 사람은 6명뿐이라 그다음은 아직 몰라요.'
      )
    ).toBeInTheDocument()
  })

  it.each([
    [
      'the steps before were not measured either',
      { kind: 'few', at: 'got', from: 12, fineBefore: false },
      '아직 몰라요. 온 사람이 12명이라 적어요.',
    ],
    [
      'nobody came at all',
      { kind: 'few', at: 'got', from: 0, fineBefore: false },
      '아직 몰라요. 온 사람이 없었어요.',
    ],
    [
      'counted since a short time',
      { kind: 'new', at: 'pressed' },
      '아직 몰라요. 세기 시작한 지 얼마 안 됐어요.',
    ],
    [
      'people whose sign-in cannot be followed are left out',
      { kind: 'leak', at: 'signin', from: 31, to: 2, share: 0.3 },
      '로그인했는지 아는 사람 31명, 로그인한 사람 2명',
    ],
  ] as [string, Leak, string][])('%s', async (_name, leak, words) => {
    await show(view({ report: report({ leaks: { ...report().leaks, couple: leak } }) }))
    expect(part('상품 다섯 개').getByText(words)).toBeInTheDocument()
  })

  it('says once what holds for all five: too few people, or counted since a short time', async () => {
    const all = (leak: Leak) =>
      view({
        report: report({
          leaks: Object.fromEntries(
            SALES_PRODUCTS.map((product) => [product, leak])
          ) as SalesReport['leaks'],
        }),
      })
    await show(all({ kind: 'new', at: 'pressed' }))
    const words = () => part('상품 다섯 개')
    expect(
      words().getByText('세기 시작한 지 얼마 안 돼서 어디서 막히는지 아직 몰라요.')
    ).toBeInTheDocument()
    expect(words().queryByText(/사람이 아직 적어서/)).not.toBeInTheDocument()
    cleanup()
    await show(all({ kind: 'few', at: 'got', from: 12, fineBefore: false }))
    expect(words().getByText('사람이 아직 적어서 어디서 막히는지 몰라요.')).toBeInTheDocument()
    cleanup()
    // The good news of the first steps is not lost in one line for all.
    await show(all({ kind: 'few', at: 'checkout', from: 6, fineBefore: true }))
    expect(words().getAllByText(/앞 단계는 괜찮아 보여요/)).toHaveLength(5)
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
    cleanup()
    await show(
      view({
        report: report({
          cards: { ...base.cards, calendar_year: { shown: 'unread', pressed: 'unread' } },
        }),
      })
    )
    expect(
      part('AI가 바꾼 것').getByText('본 사람 수와 누른 사람 수를 못 읽었어요.')
    ).toBeInTheDocument()
  })

  it('says over which days the cards are counted', async () => {
    await show(view())
    const changes = part('AI가 바꾼 것')
    expect(changes.getByText('본 사람 11명 · 누른 사람 1명')).toBeInTheDocument()
    expect(changes.getByText(/지난 28일과 오늘을 센 거예요/)).toBeInTheDocument()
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
        /^한국 시간 1월 1일에 8시간쯤 사이트 버튼이 안 눌렸어요. 그래서 지난 28일 숫자는/
      )
    ).toBeInTheDocument()
    expect(part('판매와 방문자').queryByText(/버튼이 안 눌렸어요/)).not.toBeInTheDocument()
  })

  it('names every window with dead buttons, today and yesterday too', async () => {
    const { windows } = report()
    const dead = (['today', 'yesterday', 'last7', 'last28'] as const).map((key) => [
      key,
      { ...windows[key], deadButtons: true },
    ])
    await show(view({ report: report({ windows: { ...windows, ...Object.fromEntries(dead) } }) }))
    expect(
      part('판매와 방문자').getByText(/그래서 오늘, 어제, 지난 7일, 지난 28일 숫자는 실제보다/)
    ).toBeInTheDocument()
    expect(part('상품 다섯 개').queryByText(/버튼이 안 눌렸어요/)).not.toBeInTheDocument()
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
    expect(part('AI의 분석').getByText(/^AI 글에 틀린 데가 있어서 뺐어요/)).toBeInTheDocument()
    expect(part('더 큰 일 제안').getByText(/미리 준비해 둔 글이에요/)).toBeInTheDocument()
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
    expect(top.queryByText(/하나도 안 팔리는 주/)).not.toBeInTheDocument()
    expect(top.queryByText(/판매 없이/)).not.toBeInTheDocument()
  })

  it('a pack without a known price: said, and the known money stays', async () => {
    const week = saleWeek().report
    const unpricedSales = { ...week.unpricedSales, last7: 1, last28: 2 }
    await show(view({ report: { ...week, unpricedSales } }))
    expect(part('판매와 방문자').getByText('$9.99')).toBeInTheDocument()
    expect(
      part('판매와 방문자').getByText('팔린 팩 1건은 값을 몰라서 들어온 돈에 안 넣었어요.')
    ).toBeInTheDocument()
    expect(part('상품 다섯 개').getByText(/팔린 팩 2건은 값을 몰라서/)).toBeInTheDocument()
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
    expect(part('판매와 방문자').getByText('팔린 곳: 어느 상품인지 모름 1건')).toBeInTheDocument()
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
    expect(part('판매와 방문자').queryByText(/안 팔려요|안 팔리는 주/)).not.toBeInTheDocument()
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
    expect(within(top).getByText('지금 못 읽었어요. 0건이 아닐 수 있어요.')).toBeInTheDocument()
    expect(top.textContent).not.toMatch(/0명|\$0/)
    expect(part('상품 다섯 개').getAllByText('못 읽은 숫자가 있어서 말할 수 없어요.')).toHaveLength(
      5
    )
  })

  it('store away: says so, keeps the numbers, and offers no button that cannot work', async () => {
    await show(storeAway())
    expect(screen.getByText('저장해 둔 기록을 지금 못 읽어요.')).toBeInTheDocument()
    expect(part('판매와 방문자').getByText('약 138명')).toBeInTheDocument()
    expect(screen.getAllByRole('region')).toHaveLength(2)
    expect(
      screen.queryByRole('button', { name: /분석하기|멈추기|다시 켜기|되돌리기/ })
    ).not.toBeInTheDocument()
  })

  it('switched off in the settings: says how to switch it on, no switches here', async () => {
    await show(view({ mode: 'off' }))
    expect(screen.getByText('사이트 설정에서 꺼져 있어요.')).toBeInTheDocument()
    expect(screen.getByText(/Claude에게 「매출 AI를 켜 줘」라고/)).toBeInTheDocument()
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

  it.each([
    [{ day: 0.5, month: 1.2 }, /오늘은 ‘지금 분석하기’를 다 썼어요\. 내일 다시/],
    [{ day: 0, month: 2.5 }, /이번 달에는 ‘지금 분석하기’를 다 썼어요\. 월요일 분석은 그대로/],
  ])('the smaller limit of the button: %j', async (spentUsd, words) => {
    const lastRun = { at: '2027-01-26T06:10:20.000Z', outcome: 'no_money' as const }
    await show(view({ state: state({ lastRun }), spentUsd }))
    expect(part('AI의 분석').getByText(words)).toBeInTheDocument()
  })

  it('numbers away: says that nothing was asked and nothing was paid', async () => {
    const lastRun = { at: '2027-01-26T06:10:20.000Z', outcome: 'unread' as const }
    await show(view({ state: state({ lastRun }) }))
    expect(
      part('AI의 분석').getByText(
        '숫자를 못 읽어서 AI에게 묻지 않았어요. 돈도 안 썼고, 바뀐 것도 없어요.'
      )
    ).toBeInTheDocument()
  })
})

describe('the buttons', () => {
  it('undo sends the id and shows the answer where it was pressed', async () => {
    const [change, older] = state().changes
    const undone = { ...change, undoneAt: '2027-01-26T08:30:00.000Z' }
    await show(
      view(),
      kept({
        state: state({
          cards: { calendar: 'calendar_today', couple: 'couple_today', daily: 'daily_today' },
          changes: [undone, older],
        }),
      })
    )
    press('캘린더 결과 아래 되돌리기')
    expect(await screen.findByRole('status')).toHaveTextContent(
      '되돌렸어요. 손님 화면에는 몇 분 안에 바뀌어요.'
    )
    expect(sent()).toEqual({ action: 'undo', id: 'c2' })
    expect(screen.queryByRole('button', { name: /되돌리기/ })).not.toBeInTheDocument()
    expect(screen.getByText('(1월 26일에 되돌림)')).toBeInTheDocument()
    // The answer brought no numbers, so the ones from before stay.
    expect(part('판매와 방문자').getByText('약 138명')).toBeInTheDocument()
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
    await show(view({ state: state({ changes: [second, first] }) }), kept())
    press('캘린더 결과 아래 되돌리기')
    await screen.findByRole('status')
    expect(sent()).toEqual({ action: 'undo', id: 'c2' })
  })

  it.each([
    ['moved_on', '그 뒤에 또 바뀌어서 이건 되돌릴 수 없어요.'],
    ['not_found', '이 기록을 찾지 못했어요.'],
    ['not_saved', '저장이 안 됐어요.'],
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
    await show(view(), kept({ mode: 'stopped' }))
    press('멈추기')
    expect(await screen.findByRole('status')).toHaveTextContent('멈췄어요.')
    expect(sent()).toEqual({ action: 'stop' })
    expect(screen.getByText('멈춰 있어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '지금 분석하기' })).not.toBeInTheDocument()
    expect(part('판매와 방문자').getByText('약 138명')).toBeInTheDocument()

    fetchMock.mockResolvedValueOnce(kept())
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

it('the made-up plan of these tests and pictures is one the check lets through', () => {
  const given = report()
  const { stuck, cause, week, pick, fromCode } = PLAN
  // The last sentence of a proposal is put there by code, and speaks of prices on purpose.
  const proposal = PLAN.proposal.replace(/ 가격, 크레딧, .*$/, '')
  const facts = salesFacts({
    report: given,
    state: state(),
    allowed: [],
    reason: 'weekly',
    now: new Date(PLAN.at),
  })
  const answer = { stuck, cause, week, pick: 0, pickWhy: '', proposal }
  const checked = checkAnswer(answer, { facts, report: given, allowed: [] })
  expect(checked).toMatchObject({ stuck, cause, week, fromCode, faults: [] })
  expect(checked?.proposal).toBe(PLAN.proposal)
  expect(pick).toBe('calendar_year')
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
