// The bigger work the sales AI may ask for: a fixed list, chosen by rule, of which it names one by its number. It writes
// no order and no number; the sentence with the counts comes from here too. Pure.
//
// A repair session of Claude builds the order, and only the owner lets it go live. Nothing here starts anything.
// The repository is public, so an order says what to look at, never what is weak.
import { freeResult } from './leak'
import { triedEverything } from './levers'
import { PLACE_NAME, PRODUCT_NAME } from './names'
import {
  CARD_PLACES,
  LEAK_MIN_PEOPLE,
  ORDERS_READ_DAYS,
  SALES_PRODUCTS,
  type Count,
  type OrderId,
  type PlannedOrder,
  type SalesReport,
  type SalesState,
} from './types'
import { daysSince } from './windows'
import { socialDayKey } from '@/lib/social/dayKey'

export interface WorkOrder {
  /** Korean, as the page shows it. */
  title: string
  /** When the rule asks for it. */
  why: string
  what: string
  done: string
  /** Where to begin reading. */
  files: string[]
  /** It is described and asked first, because it touches something that is not built alone. */
  askFirst: boolean
}

/** Every order starts from the newest main and follows these. */
export const ORDER_START = 'main'
export const ORDER_FORBIDDEN =
  '출시, 설정과 키, 가격, 크레딧, 결제, 환불, 로그인 규칙, 동의, 약관, 안전 검사, 계산은 혼자 고치지 않아요. 회원이나 편지는 읽지 않아요. 파일은 40개까지만 고쳐요.'

export const WORK_ORDERS: Record<OrderId, WorkOrder> = {
  pay_broken: {
    title: '결제 고치기',
    why: '결제 설정이 우리 값과 다르거나, 돈은 냈는데 크레딧이 안 들어간 사람이 있어요.',
    what: '어디가 다른지 찾고, 고치는 방법을 적어서 물어봐요.',
    done: '결제 설정이 맞고, 돈을 낸 사람이 모두 크레딧을 받았어요.',
    files: ['src/lib/admin/paymentsConfigCheck.ts', 'src/lib/sales/watch.ts'],
    askFirst: true,
  },
  door: {
    title: '로그인까지 가는 길 살피기',
    why: '로그인 창을 본 사람이 10명 이상인데 들어온 사람이 없어요.',
    what: '휴대폰과 앱 안에서 로그인 창이 어떻게 보이는지 직접 따라가 봐요.',
    done: '가짜 사람으로 끝까지 따라가 로그인했고, 막히던 화면이 고쳐졌어요.',
    files: ['src/components/auth'],
    askFirst: false,
  },
  path: {
    title: '결제 창까지 가는 길 살피기',
    why: '유료 버튼을 누른 사람이 10명 이상인데 결제 창으로 간 사람이 없어요.',
    what: '버튼을 누른 뒤 화면을 하나씩 따라가 봐요.',
    done: '가짜 사람으로 버튼에서 결제 창까지 갔고, 막히던 화면이 고쳐졌어요.',
    files: ['src/components/yearReport', 'src/app/pricing'],
    askFirst: false,
  },
  pay_page: {
    title: '결제 화면 살피기',
    why: '결제 창으로 간 사람이 5명 이상인데 산 사람이 없어요.',
    what: '결제 화면에 무엇이 보이는지 적고, 바꿀 것을 물어봐요.',
    done: '결제 화면 사진과 바꿀 것 하나를 보냈어요.',
    files: ['src/app/pricing', 'src/lib/stripe'],
    askFirst: true,
  },
  card: {
    title: '무료 결과 다음 단계 고치기',
    why: '무료 결과를 본 사람이 30명 이상인데, 100명 중 3명도 다음으로 안 가요.',
    what: '무료 결과 아래에 무엇이 보이는지 휴대폰 크기로 보고 고쳐요.',
    done: '다음 단계가 바로 보이고, 사진으로 확인했어요.',
    files: ['src/components/site/NextCard.tsx', 'src/lib/sales/cards.ts'],
    askFirst: false,
  },
  new_lines: {
    title: '새 카드 문장 쓰기',
    why: '이 자리의 카드를 모두 한 번씩 써 봤어요.',
    what: '새 카드 두 장을 영어와 한국어로 써요.',
    done: '새 카드가 목록에 있고, 적힌 내용이 모두 코드와 맞아요.',
    files: ['src/lib/sales/cards.ts', 'src/lib/sales/types.ts'],
    askFirst: false,
  },
  visitors: {
    title: '사람을 데려올 것 만들기',
    why: '지난 7일 동안 온 사람이 150명보다 적어요.',
    what: '사람을 데려오는 무료 페이지나 글 하나를 끝까지 만들어요.',
    done: '올릴 수 있는 것 하나가 사진과 함께 준비됐어요.',
    files: ['src/app', 'src/lib/social'],
    askFirst: false,
  },
  after_goat: {
    title: '설날 뒤에 팔 것 정하기',
    why: '2월 7일부터는 글이 2027 리포트로 안 가요.',
    what: '그 뒤에 무엇을 앞에 내세울지 하나만 골라 적어요.',
    done: '제안 하나를 보냈어요.',
    files: ['src/lib/sales/types.ts', 'docs/architecture/sales-ai.md'],
    askFirst: true,
  },
  none: {
    title: '할 일 없음',
    why: '지난 7일 안에 팔렸거나, 지금 고칠 곳이 숫자에 안 보여요.',
    what: '지금 그대로 둬요.',
    done: '할 일이 없어요.',
    files: [],
    askFirst: false,
  },
}

const DOOR_PEOPLE = 10
const PATH_PEOPLE = 10
const PAY_PAGE_PEOPLE = 5
const CARD_SHARE = 0.03
const FEW_VISITORS = 150
/** First social day on which the time after the Lunar New Year is asked about. */
export const AFTER_GOAT_FROM = '2027-01-25'
/** More than this is no choice any more. */
const MOST_ORDERS = 3

export interface OrderChoice extends PlannedOrder {
  /** The number the AI gives back, from 1. */
  n: number
}

/** The sum, or null when one number is missing. */
function sum(counts: readonly Count[]): number | null {
  return counts.every((n) => typeof n === 'number') ? counts.reduce((a, b) => a + b, 0) : null
}
const atLeast = (n: Count | null, least: number): n is number => typeof n === 'number' && n >= least

/** The sentence with the counts of an order, or null when its rule does not ask for it. Not known never asks. */
type Rule = (given: {
  report: SalesReport
  state: Pick<SalesState, 'cards' | 'changes' | 'orders'>
  day: string
  yearOnSale: boolean
}) => string | null

const RULES: Record<Exclude<OrderId, 'none'>, Rule> = {
  pay_broken: ({ report: { pay } }) => {
    const said = [
      pay.setup.state === 'fault'
        ? `결제 설정에서 다른 곳이 ${pay.setup.faults.length}가지예요.`
        : '',
      atLeast(pay.paidWithoutCredits, 1)
        ? `돈은 냈는데 크레딧이 안 들어간 결제가 ${pay.paidWithoutCredits}건이에요.`
        : '',
    ].filter(Boolean)
    return said.length > 0 ? said.join(' ') : null
  },
  door: ({ report: { products } }) => {
    const months = SALES_PRODUCTS.map((product) => products[product].last28)
    const saw = sum(months.map((n) => n.signin))
    // Whom we cannot follow is in neither number, so one of them is enough to say nothing.
    const stopped = sum(months.map((n) => n.stopped))
    return atLeast(saw, DOOR_PEOPLE) && atLeast(stopped, saw)
      ? `지난 28일 동안 로그인 창을 본 사람은 ${saw}명, 그날 로그인한 사람은 0명이에요.`
      : null
  },
  path: ({ report: { pay, site } }) =>
    atLeast(pay.pressed, PATH_PEOPLE) && site.last28.checkout === 0
      ? `지난 28일 동안 유료 버튼을 누른 사람은 ${pay.pressed}명, 결제 창으로 간 사람은 0명이에요.`
      : null,
  pay_page: ({ report: { site } }) =>
    atLeast(site.last28.checkout, PAY_PAGE_PEOPLE) && site.last28.sales === 0
      ? `지난 28일 동안 결제 창으로 간 사람은 ${site.last28.checkout}명, 팔린 팩은 0건이에요.`
      : null,
  card: ({ report: { products } }) => {
    const low = SALES_PRODUCTS.flatMap((product) => {
      const month = products[product].last28
      const got = freeResult(product, month)
      const { pressed } = month
      return atLeast(got, LEAK_MIN_PEOPLE) &&
        typeof pressed === 'number' &&
        pressed < got * CARD_SHARE
        ? [`${PRODUCT_NAME[product]}: 무료 결과를 본 사람 ${got}명, 다음으로 간 사람 ${pressed}명.`]
        : []
    })
    return low.length > 0 ? `지난 28일이에요. ${low.join(' ')}` : null
  },
  new_lines: ({ state, day, yearOnSale }) => {
    const empty = CARD_PLACES.filter((place) =>
      triedEverything(
        place,
        state.cards[place],
        new Set(state.changes.filter((one) => one.place === place).map((one) => one.to)),
        day,
        yearOnSale
      )
    )
    return empty.length > 0
      ? `카드를 모두 써 본 자리: ${empty.map((place) => PLACE_NAME[place]).join(', ')}.`
      : null
  },
  visitors: ({ report: { site } }) =>
    typeof site.last7.visitors === 'number' && site.last7.visitors < FEW_VISITORS
      ? `지난 7일 동안 온 사람은 ${site.last7.visitors}명이에요.`
      : null,
  // Once: it stays in the list of orders that were given.
  after_goat: ({ state, day }) =>
    day >= AFTER_GOAT_FROM && !state.orders.some((order) => order.id === 'after_goat')
      ? '글이 2027 리포트로 가는 마지막 날은 2월 6일이에요.'
      : null,
}

/**
 * The orders the AI may choose from, the most urgent first, never empty. Trouble with paying is the only choice when it
 * is there. After a sale in the last seven days nothing bigger is changed.
 */
export function possibleOrders(
  report: SalesReport,
  state: Pick<SalesState, 'cards' | 'changes' | 'orders'>,
  now: Date,
  yearOnSale: boolean
): OrderChoice[] {
  const given = { report, state, day: socialDayKey(now), yearOnSale }
  const ask = (id: Exclude<OrderId, 'none'>): PlannedOrder[] => {
    const counts = RULES[id](given)
    return counts === null ? [] : [{ id, counts }]
  }
  const none: PlannedOrder = { id: 'none', counts: '' }
  const numbered = (orders: PlannedOrder[]) =>
    (orders.length > 0 ? orders : [none]).map((order, i) => ({ n: i + 1, ...order }))

  const broken = ask('pay_broken')
  if (broken.length > 0) return numbered(broken)
  const sold = [report.site.last7.sales, report.site.today.sales]
  if (sold.some((n) => atLeast(n, 1)))
    return numbered([{ id: 'none', counts: '지난 7일 안에 팔렸어요.' }])

  const ids = Object.keys(RULES) as Exclude<OrderId, 'none'>[]
  return numbered(ids.flatMap(ask).slice(0, MOST_ORDERS))
}

/** The whole order in plain Korean, to copy into a session. */
export function orderText({ id, counts }: PlannedOrder): string {
  const order = WORK_ORDERS[id]
  return [
    `할 일: ${order.title}`,
    `왜: ${order.why}${counts ? ` ${counts}` : ''}`,
    `무엇을: ${order.what}`,
    `끝나는 때: ${order.done}`,
    ...(order.files.length > 0 ? [`먼저 볼 곳: ${order.files.join(', ')}`] : []),
    `시작: ${ORDER_START}에서 새 가지를 만들어요.`,
    `하지 않는 것: ${ORDER_FORBIDDEN}`,
    order.askFirst
      ? '고치기 전에 먼저 적어서 물어봐요.'
      : '다 만든 뒤 사진 한 장과 함께 “올려도 돼요?” 하고 물어봐요.',
  ].join('\n')
}

/** When a repair session last picked the orders up, or null when that is longer ago than ORDERS_READ_DAYS or never. */
export function ordersPickedUp(
  { ordersReadAt }: Pick<SalesState, 'ordersReadAt'>,
  now: Date
): string | null {
  return ordersReadAt !== null && daysSince(ordersReadAt, now) <= ORDERS_READ_DAYS
    ? ordersReadAt
    : null
}
