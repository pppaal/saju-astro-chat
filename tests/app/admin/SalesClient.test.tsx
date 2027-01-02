// The page "매출 AI" in every state. All numbers are MADE UP (salesView.fixture.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import AuditClient from '@/app/admin/audit/AuditClient'
import { reachRows } from '@/app/admin/sales/postWords'
import SalesClient from '@/app/admin/sales/SalesClient'
import { CARD_NAME } from '@/lib/sales/cards'
import {
  AI_ACTOR,
  FIRST_VALUES,
  LABELS,
  SALES_AUDIT,
  SALES_PRODUCTS,
  SALES_STEPS,
  SALES_WINDOWS,
  SITE_STEPS,
  type Count,
  type Leak,
  type MonthRow,
  type SalesAnswer,
  type SalesReport,
  type SalesView,
} from '@/lib/sales/types'
import { MONTH_ORDERS, orderText, WORK_ORDERS } from '@/lib/sales/workOrders'
import { labelCounts } from '@/lib/sales/unread'
import type { ReachDay, ReachNetworkDay, ReachView } from '@/lib/social/reach/types'
import {
  firstDay,
  halfYear,
  payBroken,
  PLAN,
  REACH,
  report,
  saleWeek,
  state,
  storeAway,
  view,
} from './salesView.fixture'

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
      '한눈에',
      '숫자 풀이',
      'AI가 바꾼 것',
      '클로드가 고칠 일',
      'AI의 분석',
      '상품 다섯 개',
      '어디서 왔나',
      '인스타그램과 쓰레드',
      '결제와 답',
      '달마다',
      '켜고 끄기',
    ])
  })

  it('a hurried look needs no tap: everything that is not in the first screen is closed', async () => {
    await show(view())
    expect([...document.querySelectorAll('details')].filter((el) => el.open)).toEqual([])
    const first = ['판매와 방문자', '한눈에', '숫자 풀이', '켜고 끄기']
    for (const region of screen.getAllByRole('region')) {
      const folded = region.firstElementChild?.tagName === 'DETAILS'
      expect(folded, region.getAttribute('aria-label') ?? '').toBe(
        !first.includes(region.getAttribute('aria-label') ?? '')
      )
    }
  })

  it('puts sales, the goal and visitors side by side', async () => {
    await show(view())
    const top = part('판매와 방문자')
    expect(top.getByText('0건')).toBeInTheDocument()
    expect(top.getByText('목표는 1건이에요')).toBeInTheDocument()
    expect(top.getByText('약 138명')).toBeInTheDocument()
    expect(top.getByText('그 전 7일 약 121명')).toBeInTheDocument()
    const lines = part('숫자 풀이')
    expect(lines.getByText('판매 없이 26일이 지났어요.')).toBeInTheDocument()
    expect(
      lines.getByText(
        '이 정도 손님이면 하나도 안 팔리는 주가 100번에 50번쯤이에요. 그러니 이번 주만 보고는 아직 몰라요.'
      )
    ).toBeInTheDocument()
    expect(
      lines.getByText('오늘(미국 날짜)은 지금까지 약 11명이 왔고, 판매는 0건이에요.')
    ).toBeInTheDocument()
  })

  it.each([
    [1, /100번에 한 번도 안 돼요/],
    [2, /100번에 2번쯤이에요\. 어디서 막히는지는 ‘상품 다섯 개’에/],
    [98, /100번에 98번쯤이에요\. 그러니 이번 주만/],
    [99, /거의 늘 하나도 안 팔려요/],
  ])('a chance of %i percent is never told as 0 or as certain', async (noSaleChance, words) => {
    await show(view({ report: report({ noSaleChance }) }))
    const top = screen.getByRole('region', { name: '숫자 풀이' })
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
        '크레딧이 모자란 사람이 6명뿐이라 그다음은 아직 몰라요. 그 앞은 괜찮아 보여요.'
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
    expect(words().getAllByText(/그 앞은 괜찮아 보여요/)).toHaveLength(5)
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
    expect(products.getByText(/–는 그 상품에는 없는 단계라는 뜻이에요/)).toBeInTheDocument()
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
    expect(part('숫자 풀이').queryByText(/버튼이 안 눌렸어요/)).not.toBeInTheDocument()
  })

  it('names every window with dead buttons, today and yesterday too', async () => {
    const { windows } = report()
    const dead = (['today', 'yesterday', 'last7', 'last28'] as const).map((key) => [
      key,
      { ...windows[key], deadButtons: true },
    ])
    await show(view({ report: report({ windows: { ...windows, ...Object.fromEntries(dead) } }) }))
    expect(
      part('숫자 풀이').getByText(/그래서 오늘, 어제, 지난 7일, 지난 28일 숫자는 실제보다/)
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
    await show(view({ state: state({ plan: { ...PLAN, fromCode: ['analysis', 'order'] } }) }))
    expect(part('AI의 분석').getByText(/^AI 글에 틀린 데가 있어서 뺐어요/)).toBeInTheDocument()
    expect(
      part('클로드가 고칠 일').getByText(/^AI가 고른 번호가 목록에 없어서/)
    ).toBeInTheDocument()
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
    expect(part('숫자 풀이').queryByText(/하나도 안 팔리는 주/)).not.toBeInTheDocument()
    expect(part('숫자 풀이').queryByText(/판매 없이/)).not.toBeInTheDocument()
  })

  it('a pack without a known price: said, and the known money stays', async () => {
    const week = saleWeek().report
    const unpricedSales = { ...week.unpricedSales, last7: 1, last28: 2 }
    await show(view({ report: { ...week, unpricedSales } }))
    expect(part('판매와 방문자').getByText('$9.99')).toBeInTheDocument()
    expect(
      part('숫자 풀이').getByText('팔린 팩 1건은 값을 몰라서 들어온 돈에 안 넣었어요.')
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

  it('never run yet: says when it will think, shows no undo and no work', async () => {
    await show(firstDay())
    expect(screen.getByText('AI가 아직 한 번도 안 봤어요.')).toBeInTheDocument()
    expect(
      part('AI의 분석').getByText(/^아직 분석한 적이 없어요\. 매주 월요일/)
    ).toBeInTheDocument()
    expect(part('AI가 바꾼 것').getByText('아직 바꾼 게 없어요.')).toBeInTheDocument()
    expect(part('클로드가 고칠 일').getByText('첫 분석 뒤에 정해요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /복사하기/ })).not.toBeInTheDocument()
    expect(part('인스타그램과 쓰레드').getAllByText(/아직 모은 숫자가 없어요/)).not.toHaveLength(0)
    expect(screen.queryByRole('button', { name: /되돌리기/ })).not.toBeInTheDocument()
    expect(
      part('상품 다섯 개').getByText('사람이 아직 적어서 어디서 막히는지 몰라요.')
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '지금 분석하기' })).toBeEnabled()
  })

  it('no visitors: asks to look whether the site opens', async () => {
    await show(view({ report: allCounts(0) }))
    expect(part('판매와 방문자').getByText('그 전 7일 0명')).toBeInTheDocument()
    expect(part('숫자 풀이').getByText(/사이트가 열리는지/)).toBeInTheDocument()
    expect(part('숫자 풀이').queryByText(/안 팔려요|안 팔리는 주/)).not.toBeInTheDocument()
    expect(part('한눈에').getByText('7일 동안 아무도 안 왔어요.')).toBeInTheDocument()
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
    expect(part('한눈에').getByText('저장해 둔 기록을 못 읽었어요.')).toBeInTheDocument()
    expect(
      part('한눈에').getByText('저장해 둔 기록을 못 읽어요. AI가 쉬고 있어요.')
    ).toBeInTheDocument()
    for (const name of ['AI가 바꾼 것', '클로드가 고칠 일', 'AI의 분석', '켜고 끄기']) {
      expect(screen.queryByRole('region', { name })).not.toBeInTheDocument()
    }
    expect(part('달마다').getAllByText(/못 읽었어요/)).not.toHaveLength(0)
    expect(
      screen.queryByRole('button', { name: /분석하기|멈추기|다시 켜기|되돌리기|복사하기/ })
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
          cards: FIRST_VALUES,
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

  it('only what stands now can be undone: every place of its own', async () => {
    await show(view())
    expect(
      screen.getAllByRole('button', { name: /되돌리기/ }).map((el) => el.getAttribute('aria-label'))
    ).toEqual([
      '캘린더 결과 아래 되돌리기',
      '글이 데려가는 곳 되돌리기',
      '하루 한 장 예시 그림 되돌리기',
      '2027 무료 결과 맨 위 되돌리기',
    ])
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
    expect(
      part('AI가 바꾼 것').getByText(/^지금은 손님에게 처음 화면이 보여요/)
    ).toBeInTheDocument()
    expect(part('한눈에').getByText('멈춰 있어서 아무것도 안 바꿔요.')).toBeInTheDocument()
  })
})

describe('paying: on top only when something is wrong', () => {
  it('a fault stands above everything, in plain words, and the glance and the work point to it', async () => {
    await show(payBroken())
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('결제에 문제가 있어요.')
    expect(alert).toHaveTextContent('돈 단위가 달라요.')
    expect(alert).toHaveTextContent('애플페이나 구글페이가 꺼져 있어요.')
    expect(alert).toHaveTextContent('돈은 냈는데 크레딧이 안 간 결제가 1건 있어요.')
    expect(within(alert).getByRole('link')).toHaveAttribute('href', '/admin/revenue')
    expect(
      alert.compareDocumentPosition(screen.getByRole('region', { name: '판매와 방문자' })) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(part('한눈에').getByText('결제가 이상해요. 맨 위를 봐 주세요.')).toBeInTheDocument()
    expect(part('클로드가 고칠 일').getByText(/고치기 전에 먼저 물어봐요/)).toBeInTheDocument()
  })

  it('all fine: nothing on top, one word below', async () => {
    await show(view())
    expect(screen.queryByText('결제에 문제가 있어요.')).not.toBeInTheDocument()
    expect(part('한눈에').getByText('없어요.')).toBeInTheDocument()
    expect(part('결제와 답').getByText(/애플페이와 구글페이가 모두 맞아요/)).toBeInTheDocument()
  })

  it('not read is not fine and not a fault: no alarm, but said', async () => {
    const pay: SalesReport['pay'] = {
      setup: { state: 'unread' },
      windows: { opened: 'unread', paid: 'unread', expired: 'unread', refused: 'unread' },
      pressed: 'unread',
      paidWithoutCredits: 'unread',
    }
    const answers = { failed: 'unread', missing: 'unread' } as const
    await show(view({ report: report({ pay, answers }) }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(
      part('한눈에').getByText(
        '지금 확인 못 한 것: 결제 설정, 돈을 낸 사람의 크레딧, 결제 창 수, 답이 안 나온 일, 못 받은 답. 나머지는 괜찮아요.'
      )
    ).toBeInTheDocument()
    const fold = screen.getByRole('region', { name: '결제와 답' })
    expect(fold.textContent).not.toMatch(/0명|0번|0건/)
  })

  it('numbers of the last 28 days, each with its own unit', async () => {
    await show(view())
    const rows = part('결제와 답')
    for (const [name, value] of [
      ['유료 버튼을 누른 사람', '13명'],
      ['결제 창이 열린 횟수', '4번'],
      ['안 내고 닫힌 횟수', '3번'],
      ['카드가 거절된 횟수', '0번'],
      ['답이 안 나와서 크레딧을 돌려준 일', '1건'],
    ]) {
      expect(rows.getByText(name).nextElementSibling).toHaveTextContent(value)
    }
  })
})

describe('at a glance', () => {
  it('what was changed this week, where the posts lead, and the first review day', async () => {
    await show(view())
    const rows = part('한눈에')
    expect(rows.getByText('캘린더 결과 아래: ‘2027 미리보기 카드’로 바꿨어요.')).toBeInTheDocument()
    expect(
      rows.getByText('모든 글을 2027 페이지로 보내요. 첫 달 점검은 2월 1일이에요.')
    ).toBeInTheDocument()
    expect(rows.queryByText('정해 주실 것')).not.toBeInTheDocument()
  })

  it('the report is not on sale: no sentence says that posts or pages lead to it', async () => {
    await show(view({ yearOnSale: false }))
    expect(part('한눈에').getByText(/^모든 글을 캘린더로 보내요\./)).toBeInTheDocument()
    expect(screen.queryByText(/2027 페이지로 보내요/)).not.toBeInTheDocument()
    expect(
      part('AI가 바꾼 것').getAllByText(/^2027 리포트를 지금 안 팔아서 지금은 ‘/)
    ).toHaveLength(4)
  })

  it('says how much it may change, and that taking back what did worse comes on top', async () => {
    await show(view())
    expect(
      part('AI가 바꾼 것').getByText(/한 주에 둘까지만 바꿔요\. 나빠져서 되돌리는 것은 빼고요\./)
    ).toBeInTheDocument()
  })

  it('counts what the machine did besides: a brake and what it took back by itself', async () => {
    const [change, older, ...rest] = state().changes
    const undone = {
      ...older,
      undoneAt: '2027-01-24T06:12:00.000Z',
      verdict: {
        at: '2027-01-24T06:12:00.000Z',
        is: 'fewer' as const,
        because: 'numbers' as const,
        before: { seen: 210, pressed: 41 },
        after: { seen: 198, pressed: 12 },
      },
    }
    const fixed = [{ id: 'f2', at: '2027-01-26T01:00:00.000Z', what: 'text_stopped' as const }]
    await show(view({ state: state({ changes: [change, undone, ...rest], fixed }) }))
    expect(
      part('한눈에').getByText(
        '하루 한 번 쓰는 글을 멈췄어요. 만화보다 훨씬 적게 봤어요. 그 밖에 2가지 더 있어요.'
      )
    ).toBeInTheDocument()
    expect(part('AI가 바꾼 것').getByText('(1월 24일에 줄어서 스스로 되돌림)')).toBeInTheDocument()
  })

  it('a quiet week says so', async () => {
    await show(view({ state: state({ changes: [], fixed: [], cards: FIRST_VALUES }) }))
    expect(part('한눈에').getByText('아무것도 안 바꿨어요.')).toBeInTheDocument()
  })

  it('few visitors: reasons, not proof. Enough visitors: no such sentence', async () => {
    const words = '아직 온 사람이 적어서, AI가 짐작으로 골라요.'
    await show(view())
    expect(part('숫자 풀이').getByText(words)).toBeInTheDocument()
    cleanup()
    const base = report()
    const last7 = { ...base.site.last7, visitors: 640 }
    await show(view({ report: report({ site: { ...base.site, last7 } }) }))
    expect(screen.queryByText(words)).not.toBeInTheDocument()
  })
})

describe('what the AI changed', () => {
  it('tells how it went, with the numbers of both sides, and never as a proof', async () => {
    await show(view())
    const changes = part('AI가 바꾼 것')
    expect(
      changes.getByText(
        '아직 몰라요. 차이가 우연일 수 있어요. 전: 본 사람 92명, 누른 사람 3명. 뒤: 본 사람 104명, 누른 사람 6명.'
      )
    ).toBeInTheDocument()
    expect(changes.getAllByText('결과는 아직 세는 중이에요.')).toHaveLength(3)
  })

  it('a stopped post can be started again', async () => {
    const fixed = [{ id: 'f2', at: '2027-01-24T01:00:00.000Z', what: 'text_stopped' as const }]
    const again = [{ ...fixed[0], undoneAt: '2027-01-26T08:30:00.000Z' }]
    await show(view({ state: state({ fixed }) }), kept({ state: state({ fixed: again }) }))
    press('멈춘 글 되돌리기')
    expect(await screen.findByRole('status')).toHaveTextContent('되돌렸어요.')
    expect(screen.getByText('(1월 26일에 되돌림)')).toBeInTheDocument()
    expect(sent()).toEqual({ action: 'undo', id: 'f2' })
  })

  it('the other fixed changes are told, without a button that cannot work', async () => {
    await show(view())
    const changes = part('AI가 바꾼 것')
    expect(changes.getByText('1월 5일: 쓰레드에 하루 다섯 자리를 써요.')).toBeInTheDocument()
    expect(changes.queryByRole('button', { name: '멈춘 글 되돌리기' })).not.toBeInTheDocument()
  })

  it('names the days it was stopped', async () => {
    const pauses = [{ from: '2027-01-08T01:00:00.000Z', to: '2027-01-10T01:00:00.000Z' }]
    await show(view({ state: state({ pauses }) }))
    expect(part('AI가 바꾼 것').getByText('AI가 쉬었던 때: 1월 8일~1월 10일')).toBeInTheDocument()
  })

  describe('comics, read only once the fold is open', () => {
    const comic = (id: string, over: object) => ({
      id,
      on: 'instagram',
      series: 'animals',
      title: `COMIC ${id}`,
      caption: '',
      tags: [],
      pictures: [],
      state: 'planned',
      ...over,
    })
    const look = (ok: boolean, ...faults: string[]) => ({ ok, faults, at: '2027-01-25T18:00:00Z' })
    const open = async (answer: unknown) => {
      await show(view(), answer)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      const fold = screen.getByRole('region', { name: 'AI가 바꾼 것' }).querySelector('details')!
      fold.open = true
      fireEvent(fold, new Event('toggle'))
    }

    it('released and refused, with the reason, and the way to the pictures', async () => {
      const comics = [
        comic('a', { look: look(true) }),
        comic('b', { look: look(false, 'cut_off', 'joke_unclear'), state: 'waiting' }),
        // Threads has the same comic two days later; a tap of a person is not the work of the AI.
        comic('c', { look: look(true), on: 'threads' }),
        comic('d', { look: look(true), choice: 'ok' }),
        comic('e', {}),
      ]
      await open({ ok: true, json: async () => ({ data: { toons: { comics } } }) })
      const changes = part('AI가 바꾼 것')
      expect(
        await changes.findByText('AI가 보고 올린 만화 1개, 탈이 있어서 안 올린 만화 1개.')
      ).toBeInTheDocument()
      expect(
        changes.getByText('COMIC b: 잘리거나 가려진 데가 있어요, 무슨 농담인지 알기 어려워요.')
      ).toBeInTheDocument()
      expect(changes.getByRole('link', { name: '그림을 보고 빼거나 올리기' })).toHaveAttribute(
        'href',
        '/admin/social'
      )
    })

    it('not read is said', async () => {
      await open({ ok: false, json: async () => ({}) })
      expect(await part('AI가 바꾼 것').findByText('못 읽었어요.')).toBeInTheDocument()
    })
  })
})

describe('the work for Claude', () => {
  const clipboard = (writeText: () => Promise<void>) => {
    const spy = vi.fn(writeText)
    vi.stubGlobal('navigator', { clipboard: { writeText: spy } })
    return spy
  }
  const work = () => part('클로드가 고칠 일')
  const COPY = '이번 주 일 복사하기'

  it('nobody has read it: says so and offers the whole text', async () => {
    const writeText = clipboard(async () => undefined)
    await show(view())
    expect(work().getByRole('heading', { name: WORK_ORDERS.card.title })).toBeInTheDocument()
    expect(work().getByText(/본 사람 70명 가운데 2명이 갔어요\.$/)).toBeInTheDocument()
    expect(
      work().getByText('아직 아무도 안 가져갔어요. 지금 시키려면 복사해서 클로드에게 주세요.')
    ).toBeInTheDocument()
    press(COPY)
    expect(await screen.findByText('복사했어요.')).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith(orderText(PLAN.order!))
  })

  it('says how to copy by hand when the phone refuses', async () => {
    clipboard(async () => {
      throw new Error('denied')
    })
    await show(view())
    press(COPY)
    expect(await screen.findByRole('alert')).toHaveTextContent('글을 길게 눌러 복사해 주세요.')
  })

  it('picked up: says when, and offers no copy', async () => {
    await show(view({ state: state({ ordersReadAt: '2027-01-26T01:00:00.000Z' }) }))
    expect(work().getByText('1월 26일에 클로드가 읽어 갔어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: COPY })).not.toBeInTheDocument()
  })

  it('read more than eight days ago: nobody picks work up any more', async () => {
    await show(view({ state: state({ ordersReadAt: '2027-01-10T01:00:00.000Z' }) }))
    expect(work().getByText(/^아직 아무도 안 가져갔어요/)).toBeInTheDocument()
    expect(work().getByText(/클로드에게 시키면 만들고/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: COPY })).toBeInTheDocument()
  })

  it('somebody reads the work, and this one is new: it is fetched next time, nothing to copy', async () => {
    await show(view({ state: state({ ordersReadAt: '2027-01-24T01:00:00.000Z' }) }))
    expect(
      work().getByText('클로드가 1월 24일에 마지막으로 봤어요. 다음에 볼 때 가져가요.')
    ).toBeInTheDocument()
    expect(work().queryByText(/아직 아무도 안 가져갔어요/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: COPY })).not.toBeInTheDocument()
  })

  it('the same work asked for again after it was read stays picked up', async () => {
    const given = (at: string, id: 'card' | 'pages' = 'card') => ({ at, id })
    const orders = [given(PLAN.at), given('2027-01-18T06:10:00Z'), given('2027-01-11T06:10:00Z')]
    const read = { ordersReadAt: '2027-01-20T01:00:00.000Z' }
    await show(view({ state: state({ ...read, orders }) }))
    expect(work().getByText('1월 20일에 클로드가 읽어 갔어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: COPY })).not.toBeInTheDocument()
    cleanup()
    // Other work in between: the later one is new again.
    const broken = [given(PLAN.at), given('2027-01-22T06:10:00Z', 'pages'), orders[2]]
    await show(view({ state: state({ ...read, orders: broken }) }))
    expect(work().getByText(/다음에 볼 때 가져가요/)).toBeInTheDocument()
  })

  it('says whom the long text is for', async () => {
    await show(view())
    expect(work().getByText('아래는 클로드가 읽는 글이에요.')).toBeInTheDocument()
  })

  it('nothing to build: says so, without a button', async () => {
    const plan = { ...PLAN, order: { id: 'none' as const, counts: '' } }
    await show(view({ state: state({ plan }) }))
    expect(work().getByText('지금은 없어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /복사하기/ })).not.toBeInTheDocument()
  })

  it('the month has its own bigger work', async () => {
    await show(halfYear())
    expect(
      work().getByRole('heading', { name: MONTH_ORDERS.month_couple.title })
    ).toBeInTheDocument()
  })
})

describe('where people came from', () => {
  it('one line per way in: seen, came, free result, payment window, sold', async () => {
    await show(view())
    const ways = part('어디서 왔나')
    expect(ways.getByText('28일 동안 우리 글에서 51명이 왔어요.')).toBeInTheDocument()
    expect(ways.getByRole('row', { name: /^타로 만화.* 410 14 5 0 0$/ })).toBeInTheDocument()
    expect(ways.getByRole('row', { name: /^검색.* – 118 64 1 0$/ })).toBeInTheDocument()
    expect(
      ways.getByText('아무도 안 온 곳: 캘린더 예시 그림, 커플 예시 그림, 오늘의 카드 예시 그림.')
    ).toBeInTheDocument()
    expect(
      ways.getByText(/링크가 없는 글은 몇 번 봤는지만 알아요: 2027 짧은 글 96번/)
    ).toBeInTheDocument()
    expect(
      ways.getByText('프로필 링크로 31명이 왔어요. 가장 많이 간 곳은 /free 예요 (12명).')
    ).toBeInTheDocument()
    expect(ways.getByText(/인스타그램은 사람, 쓰레드는 횟수/)).toBeInTheDocument()
  })

  it('day by day: the last seven days somebody came, not four weeks of lines', async () => {
    const labelDays = Array.from({ length: 28 }, (_, i) => ({
      day: `2027-01-${String(28 - i).padStart(2, '0')}`,
      counts: { bio: labelCounts(3) },
    }))
    await show(view({ report: report({ labelDays }) }))
    const ways = part('어디서 왔나')
    expect(ways.getByText('1월 22일')).toBeInTheDocument()
    expect(ways.queryByText('1월 21일')).not.toBeInTheDocument()
  })

  it('not read is never 0 people', async () => {
    const unread = Object.fromEntries(
      LABELS.map((label) => [label, labelCounts('unread')])
    ) as never
    await show(
      view({
        report: report({
          labels: unread,
          labelDays: [],
          profileLink: { kind: 'unread' },
        }),
        reach: null,
      })
    )
    const ways = screen.getByRole('region', { name: '어디서 왔나' })
    expect(within(ways).getByText('못 읽었어요.')).toBeInTheDocument()
    expect(within(ways).queryByText(/아무도 안 온 곳/)).not.toBeInTheDocument()
    expect(part('인스타그램과 쓰레드').getAllByText(/못 읽었어요/)).not.toHaveLength(0)
  })
})

describe('Instagram and Threads', () => {
  it('new people yesterday and in seven days, the profile, the followers and their change', async () => {
    await show(view())
    const reach = part('인스타그램과 쓰레드')
    expect(
      reach.getByRole('row', { name: /^인스타그램 48명 384명 17번 23명 7일에 \+1$/ })
    ).toBeInTheDocument()
    expect(
      reach.getByRole('row', { name: /^쓰레드 38번 326번 3번 6명 7일에 그대로$/ })
    ).toBeInTheDocument()
    expect(reach.getAllByText(/참고하는 숫자예요\. 목표는 판매예요\.$/)).toHaveLength(2)
    expect(reach.getByText(/AI는 이 숫자를 보지 않아요/)).toBeInTheDocument()
  })

  it('a setting that holds posts back is said, in the first screen too', async () => {
    const reach = {
      ...REACH,
      threads: { planned: 5, limit: 3 },
      topicRefused: '2027-01-20T10:00:00.000Z',
    }
    await show(view({ reach }))
    const fold = part('인스타그램과 쓰레드')
    // Once while it is closed, once inside.
    expect(fold.getAllByText(/사이트 설정이 3개까지만 허락해요/)).toHaveLength(2)
    expect(fold.getByText(/주제 없이 올렸어요 \(1월 20일\)/)).toBeInTheDocument()
    expect(
      part('한눈에').getByText('사이트 설정 때문에 쓰레드 글이 덜 올라가요.')
    ).toBeInTheDocument()
  })
})

describe('month by month', () => {
  it('before the first review: the day it comes', async () => {
    await show(view())
    expect(part('달마다').getByText('첫 점검은 2월 1일이에요.')).toBeInTheDocument()
    expect(part('달마다').queryByRole('table')).not.toBeInTheDocument()
  })

  it('the last six months, the newest first, and what the last review said', async () => {
    await show(halfYear())
    const months = part('달마다')
    const rows = months.getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual([
      '6월',
      '5월',
      '4월',
      '3월',
      '2월',
      '1월',
    ])
    expect(months.getByRole('row', { name: /^6월 1,480 690 9 2 \$19\.98$/ })).toBeInTheDocument()
    expect(months.getByText(/커플 카드를 바꿨는데 누른 사람이 줄어서/)).toBeInTheDocument()
    expect(months.getByText(/1월은 첫날부터 센 달이 아니라서/)).toBeInTheDocument()
    expect(months.getByText(/1월에는 몇 시간 동안 버튼이 안 눌렸어요/)).toBeInTheDocument()
    expect(
      part('한눈에').getByText(/^모든 글을 캘린더로 보내요\. 다음 달 점검은/)
    ).toBeInTheDocument()
  })

  it('a proposal about a price or a product waits for a yes, and the first screen says so', async () => {
    const proposal = '가장 싼 팩을 더 작게 나누는 게 어떨까요?'
    const months = halfYear().months as MonthRow[]
    await show(halfYear({ months: [{ ...months[0], proposal }, ...months.slice(1)] }))
    expect(part('한눈에').getByText('정해 주실 것')).toBeInTheDocument()
    expect(
      part('한눈에').getByText(`${proposal} Claude에게 좋아요 또는 싫어요라고 말해 주세요.`)
    ).toBeInTheDocument()
    expect(part('달마다').queryByText(proposal)).not.toBeInTheDocument()
  })

  it('the same proposal among the work for Claude is named as the same', async () => {
    const months = halfYear().months as MonthRow[]
    const order = { id: 'month_offer' as const, counts: '' }
    const row = { ...months[0], order, proposal: '가장 싼 팩을 나누는 게 어떨까요?' }
    await show(halfYear({ months: [row, ...months.slice(1)] }))
    expect(
      part('클로드가 고칠 일').getByText(/맨 위 ‘정해 주실 것’과 같은 일이에요/)
    ).toBeInTheDocument()
  })
})

describe('the rule sentence for a network', () => {
  const NOW = '2027-01-26T08:20:00.000Z'
  const network = (over: Partial<ReachNetworkDay>): ReachNetworkDay => ({
    planned: 3,
    posts: 3,
    views: null,
    reached: null,
    strangers: null,
    profile: null,
    followers: null,
    sends: null,
    ...over,
  })
  /** 14 days alike, the follower number moving by `step` a day. */
  const fortnight = (over: Partial<ReachNetworkDay>, step: number | null = null): ReachView => ({
    ...REACH,
    days: Array.from(
      { length: 14 },
      (_, i): ReachDay => ({
        day: new Date(Date.UTC(2027, 0, 25 - i)).toISOString().slice(0, 10),
        instagram: network({ ...over, followers: step === null ? null : 40 - i * step }),
        threads: network({}),
      })
    ),
  })
  it.each([
    ['nothing read', fortnight({}), '본 횟수를 못 읽어서 아직 몰라요.'],
    ['too few views', fortnight({ views: 50 }), '14일 동안 700번 보여서, 말하기에는 너무 적어요.'],
    ['hardly shown', fortnight({ views: 90 }), '글 하나를 30번쯤 봐요. 거의 안 보여 주고 있어요.'],
    [
      'shown, profile not read',
      fortnight({ views: 300 }),
      '보는 사람은 있어요. 프로필을 연 횟수는 못 읽었어요.',
    ],
    [
      'shown, but nobody opens the profile',
      fortnight({ views: 300, profile: 1 }, 0),
      '보는 사람은 있는데 프로필을 거의 안 열어요. 누구인지 궁금해하지 않아요.',
    ],
    [
      'opened and followed',
      fortnight({ views: 300, profile: 3 }, 1),
      '프로필을 열고 팔로우하는 사람이 있어요.',
    ],
    [
      'opened, not followed',
      fortnight({ views: 300, profile: 3 }, 0),
      '프로필은 여는데 팔로우는 안 해요. 프로필에 팔로우할 까닭이 안 보여요.',
    ],
    [
      'opened, followers not read',
      fortnight({ views: 300, profile: 3 }),
      '프로필을 여는 사람이 있어요. 팔로우로 이어지는지는 아직 몰라요.',
    ],
  ])('%s', (_name, reach, sentence) => {
    expect(reachRows(reach, NOW)[0].rule).toBe(`${sentence} 참고하는 숫자예요. 목표는 판매예요.`)
  })

  it('days that were not read are missing days, not zeros', () => {
    const days = REACH.days.map((d, i) =>
      i === 0 || i === 2 ? { ...d, instagram: network({}) } : d
    )
    const [row] = reachRows({ ...REACH, days }, NOW)
    expect(row.yesterday).toBe('모름')
    expect(row.onlyDays).toBe(5)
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
            line(
              'e',
              SALES_AUDIT.undo,
              {
                changeId: 'c1',
                from: 'calendar_year',
                to: 'calendar_today',
                verdict: 'fewer',
              },
              AI_ACTOR.email
            ),
            line('f', SALES_AUDIT.fixed, { changeId: 'f1', what: 'text_stopped' }, AI_ACTOR.email),
            line('c', SALES_AUDIT.stop, {}),
            line('d', SALES_AUDIT.start, null),
          ],
        },
      }),
    })
    render(<AuditClient />)
    expect(await screen.findByText('매출 AI가 바꿈')).toBeInTheDocument()
    expect(
      screen.getByText(`캘린더 결과 아래: ${CARD_NAME.calendar_today} → ${CARD_NAME.calendar_year}`)
    ).toBeInTheDocument()
    expect(screen.getAllByText('매출 AI가 바꾼 것 되돌림')).toHaveLength(2)
    expect(screen.getByText(/ · 줄어서 스스로 되돌림$/)).toBeInTheDocument()
    expect(screen.getByText(/^하루 한 번 쓰는 글을 멈췄어요/)).toBeInTheDocument()
    expect(screen.getByText('매출 AI 멈춤')).toBeInTheDocument()
    expect(screen.getByText('매출 AI 다시 켬')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/undefined|nothing known/)
  })
})
