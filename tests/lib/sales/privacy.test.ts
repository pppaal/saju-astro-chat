// What leaves the files: the request to the AI, the log, the store and the audit line. Personal fields are planted
// wherever somebody could add one by mistake, and none may come out. What the AI reads is written down as a snapshot, so a new
// line in the request is looked at by somebody. Everything is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const loadSalesReport = vi.hoisted(() => vi.fn())
const loadMonthCounts = vi.hoisted(() => vi.fn())
const callClaude = vi.hoisted(() => vi.fn())
const logAdminAction = vi.hoisted(() => vi.fn(async (_line: unknown) => {}))
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/cache/redis-cache', async () => (await import('./fakeRedis')).cacheFake)
vi.mock('@/lib/auth/adminAudit', () => ({ logAdminAction }))
vi.mock('@/lib/sales/report', () => ({
  loadSalesReport,
  loadMonthCounts,
  loadSides: async (dues: unknown[]) =>
    dues.map(() => ({ before: { seen: 90, pressed: 9 }, after: { seen: 90, pressed: 9 } })),
}))
vi.mock('@/lib/db/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/logger', () => ({ logger: log }))
vi.mock('@/lib/llm/claude', async (original) => ({
  extractJsonObject: (await original<typeof import('@/lib/llm/claude')>()).extractJsonObject,
  isClaudeAvailable: () => true,
  callClaude,
}))

import { emptyRedis, kept } from './fakeRedis'
import { madeUpCounts, madeUpMonth } from './madeUpMonth'
import { madeUpReport } from './madeUpReport'
import { madeUpState } from './madeUpState'
import { runSales } from '@/lib/sales/run'
import { FIRST_VALUES } from '@/lib/sales/types'

const PERSON = {
  email: 'buyer@example.com',
  name: 'Made Up Buyer',
  userId: 'cmadeupuser',
  visitorId: 'vmadeupmark',
  birthDate: '1990-05-15',
  ip: '203.0.113.7',
  stripePaymentId: 'pi_madeup',
}
const SECRET = Object.values(PERSON)

/** Every object in it carries a person, apart from lists that are read by their keys. */
function planted<T>(value: T): T {
  if (Array.isArray(value)) return value.map(planted) as T
  if (value === null || typeof value !== 'object') return value
  const own = Object.fromEntries(Object.entries(value).map(([key, one]) => [key, planted(one)]))
  return { ...own, ...PERSON } as T
}

const WEEK = {
  stuck: '아직 적어서 몰라요.',
  cause: '아마 사이트를 아는 사람이 적은 것일 수 있어요.',
  week: '한 주 더 세어 봐요.',
  pick: 1,
  pickWhy: '질문 카드를 시험해 봐요.',
  order: 1,
  why: '만화 이야기와 이어져 있어서 그래요.',
  proposal: '',
}
const change = {
  id: 'c1',
  at: '2027-02-09T11:10:00Z',
  place: 'couple',
  from: 'couple_today',
  to: 'couple_ask',
  why: 'buyer@example.com',
} as const

beforeEach(() => {
  emptyRedis()
  vi.stubEnv('SALES_AI', '')
  const state = madeUpState({
    startedAt: '2027-01-04T06:10:00Z',
    cards: { ...FIRST_VALUES, couple: 'couple_ask' },
    changes: [change],
  })
  kept.set('sales:state', JSON.stringify(state))
  kept.set('sales:months', JSON.stringify([madeUpMonth()]))
  loadSalesReport.mockImplementation(async (now: Date) =>
    planted(
      madeUpReport(now, {
        labels: { toon_tarot: { came: 90 } },
        recentSales: [{ at: '2027-02-27T11:10:00Z', product: 'year', label: 'bio', pressed: [] }],
      })
    )
  )
  loadMonthCounts.mockResolvedValue(madeUpCounts({ site: { visitors: 655, sales: 1 } }))
  callClaude.mockReset().mockResolvedValue({
    text: JSON.stringify(WEEK),
    usd: 0.2,
    model: 'made-up-model',
    stopReason: 'end_turn',
  })
  for (const fn of [...Object.values(log), logAdminAction]) fn.mockClear()
})
afterEach(() => vi.unstubAllEnvs())

const requests = () =>
  callClaude.mock.calls.map(([options]) => JSON.stringify(options, null, 1)).join('\n')

describe('no person leaves the files', () => {
  it.each([
    ['the week', '2027-02-15', 'thought'],
    ['the month', '2027-03-01', 'reviewed'],
  ])('%s: not in the request, the log or the audit', async (_name, day, outcome) => {
    expect(await runSales(new Date(`${day}T11:10:00Z`))).toBe(outcome)
    expect(callClaude).toHaveBeenCalledTimes(1)
    const logged = JSON.stringify(Object.values(log).flatMap((fn) => fn.mock.calls))
    const audited = JSON.stringify(logAdminAction.mock.calls)
    expect(logged).toContain('[sales] plan')
    for (const word of SECRET) {
      expect(requests()).not.toContain(word)
      expect(logged).not.toContain(word)
      expect(audited).not.toContain(word)
    }
    // No text of the AI and nothing it read stands in the log.
    expect(logged).not.toMatch(/[가-힣]/)
  })

  it('and nothing of the report is kept but the plan, the order and the row of the month', async () => {
    await runSales(new Date('2027-02-15T11:10:00Z'))
    await runSales(new Date('2027-03-01T11:10:00Z'))
    const state = JSON.parse(kept.get('sales:state') as string)
    // Only the reason that stood there before.
    expect(JSON.stringify(state.changes)).toContain(change.why)
    delete state.changes
    const rest = JSON.stringify([state, kept.get('sales:months')])
    for (const word of SECRET) expect(rest).not.toContain(word)
  })
})

describe('what the AI reads', () => {
  /** The headings, and the head of every table. */
  const outline = () => {
    const facts = callClaude.mock.calls[0][0].userPrompt as string
    return facts
      .split('\n')
      .filter((line) => /^## |^(?:기간|상품|들어온 길|어디서 열었나|달) \|/.test(line))
      .filter((line, i, all) => all.indexOf(line) === i)
  }

  it('in a week', async () => {
    await runSales(new Date('2027-02-15T11:10:00Z'))
    expect(outline()).toMatchInlineSnapshot(`
      [
        "## 기간",
        "## 사이트 전체",
        "기간 | 온 사람 | 새 회원 | 결제 창으로 간 사람 | 산 사람 | 팔린 팩 (건) | 들어온 돈 (달러) | 상품을 모르는 판매 (건)",
        "## 상품마다, 지난 28일",
        "상품 | 온 사람 | 무료 결과를 본 사람 | 다음 단계로 간 사람 | 로그인 창을 본 사람 | 그날 로그인 안 한 사람 | 로그인했는지 모르는 사람 | 앱 안이라 로그인이 막혔거나 브라우저로 연 사람 | 크레딧이 모자란 사람 | 결제 창으로 간 사람 | 크레딧을 쓴 사람 | 산 크레딧을 쓴 사람 | 팔린 팩 (건)",
        "## 상품마다, 지난 7일",
        "## 상품마다, 그 전 7일",
        "## 막힌 곳 (지난 28일, 코드가 계산)",
        "## 들어온 길마다, 지난 28일",
        "들어온 길 | 온 사람 | 무료 결과를 본 사람 | 유료 버튼을 누른 사람 | 로그인 창을 본 사람 | 결제 창으로 간 사람 | 같은 날 팔린 팩 (건)",
        "## 앱 안과 보통 브라우저, 지난 28일",
        "어디서 열었나 | 온 사람 | 무료 결과를 본 사람 | 유료 버튼을 누른 사람 | 로그인 창을 본 사람 | 결제 창으로 간 사람 | 같은 날 팔린 팩 (건)",
        "## 결제와 답, 지난 28일",
        "## 바꿀 수 있는 여섯 자리 (지난 28일과 오늘)",
        "## 지난 변경",
        "## 그 밖에 바뀐 것",
        "## 고를 수 있는 번호 (pick)",
        "## 클로드가 고칠 일 (order)",
      ]
    `)
  })

  it('in a month', async () => {
    await runSales(new Date('2027-03-01T11:10:00Z'))
    expect(outline()).toMatchInlineSnapshot(`
      [
        "## 사이트 전체",
        "달 | 온 사람 | 새 회원 | 결제 창으로 간 사람 | 산 사람 | 팔린 팩 (건) | 들어온 돈 (달러)",
        "## 상품마다, 2027년 2월",
        "상품 | 온 사람 | 무료 결과를 본 사람 | 다음 단계로 간 사람 | 로그인 창을 본 사람 | 그날 로그인 안 한 사람 | 로그인했는지 모르는 사람 | 앱 안이라 로그인이 막혔거나 브라우저로 연 사람 | 크레딧이 모자란 사람 | 결제 창으로 간 사람 | 크레딧을 쓴 사람 | 산 크레딧을 쓴 사람 | 팔린 팩 (건)",
        "## 들어온 길마다, 2027년 2월",
        "들어온 길 | 온 사람 | 무료 결과를 본 사람 | 유료 버튼을 누른 사람 | 로그인 창을 본 사람 | 결제 창으로 간 사람 | 같은 날 팔린 팩 (건)",
        "## 상품마다, 2027년 1월",
        "## 들어온 길마다, 2027년 1월",
        "## 그 달에 바꾼 것과 판정",
        "## 그 밖에 바뀐 것",
        "## 그 달에 클로드에게 맡긴 일",
        "## 적어 둔 지난 달들",
        "달 | 온 사람 | 새 회원 | 결제 창으로 간 사람 | 산 사람 | 팔린 팩 (건) | 들어온 돈 (달러) | 그때 정한 곳",
        "## 글이 데려가는 곳 (pick)",
        "## 클로드가 할 큰 일 (order)",
      ]
    `)
  })
})
