// The money alarms: their sentence, the page behind it and their limits. Pure; the log page of the admin
// reads it in the browser. The sentence is all that reaches the phone: no amount, no name, no address and
// no text of an error. It says which button to press, and where there is none it says so.

export type MoneyKind =
  | 'cannot_pay'
  | 'paid_no_credit'
  | 'dispute'
  | 'ai_account'
  | 'broken_answers'
  | 'gift_rush'
  | 'ai_cost_rush'
  | 'payments_unread'
  | 'first_sale'

const HOUR = 60 * 60 * 1000

interface Sentence {
  body: string
  url: string
}

interface MoneyAlert extends Sentence {
  /** Two or three words for the list of what the last look found. */
  name: string
  /** The same case is told again after this long, if it is still there. null: once and never again. */
  againAfterMs: number | null
}

/** A fault that lasts is told again after a week, not every day. */
const WHILE_BROKEN = 7 * 24 * HOUR
/** Somebody paid and waits. The paid list goes three days back, so that is at most three times. */
const EVERY_DAY = 20 * HOUR
/** Members are looked at over two days, so two looks see the same rush. */
const ONCE_IN_TWO_DAYS = 48 * HOUR
/** A list our key may not read stays unread for good. One reminder a month is enough. */
const ONCE_A_MONTH = 30 * 24 * HOUR

/** The most urgent first: in this order they go to the phone. */
export const MONEY_KINDS: Record<MoneyKind, MoneyAlert> = {
  cannot_pay: {
    name: '결제가 안 됨',
    body: '지금 손님이 결제를 못 하고 있을 수 있어요. 열리는 화면에서 ‘점검하기’를 눌러 주세요.',
    url: '/admin/revenue',
    againAfterMs: WHILE_BROKEN,
  },
  paid_no_credit: {
    name: '크레딧을 못 받은 결제',
    body: '돈을 냈는데 크레딧을 못 받은 손님이 있어요. 열리는 화면에서 ‘점검’, 그다음 ‘복구’를 눌러 주세요.',
    url: '/admin/reconcile',
    againAfterMs: EVERY_DAY,
  },
  dispute: {
    name: '카드사에 낸 취소 요청',
    body: '손님이 카드사에 결제를 취소해 달라고 했어요. 답할 날짜가 있으니 눌러서 확인해 주세요.',
    url: '/admin/webhooks',
    againAfterMs: null,
  },
  ai_account: {
    name: 'AI 계정',
    body: 'AI 계정에 돈이 떨어졌거나 문제가 있어요. 손님이 답을 못 받을 수 있으니 AI 계정에서 충전을 확인해 주세요.',
    url: '/admin/automation',
    againAfterMs: WHILE_BROKEN,
  },
  broken_answers: {
    name: '나가지 못한 답',
    body: '답이 제대로 나가지 않아 크레딧을 돌려준 일이 여러 번 있었어요. 채팅에서 살펴봐 달라고 해 주세요.',
    url: '/admin/dashboard',
    againAfterMs: null,
  },
  gift_rush: {
    name: '갑자기 늘어난 새 회원',
    body: '하루 사이에 새 회원이 갑자기 많이 늘었어요. 눌러서 확인해 주세요.',
    url: '/admin',
    againAfterMs: ONCE_IN_TWO_DAYS,
  },
  ai_cost_rush: {
    name: '들어온 돈보다 큰 AI 비용',
    body: 'AI가 손님에게 답하는 데 든 돈이 하루 동안 들어온 돈보다 커요. 누를 것은 없고, 알려만 드려요.',
    url: '/admin/revenue',
    againAfterMs: null,
  },
  payments_unread: {
    name: '며칠째 못 읽은 결제',
    body: '결제가 잘 들어갔는지 며칠째 다 확인하지 못했어요. 눌러서 무엇을 못 읽었는지 봐 주세요.',
    url: '/admin/automation',
    againAfterMs: ONCE_A_MONTH,
  },
  first_sale: {
    name: '첫 결제',
    body: '첫 결제가 들어왔어요. 축하해요.',
    url: '/admin/revenue',
    againAfterMs: null,
  },
}

const ONE_PACK_BROKEN: Sentence = {
  body: '결제가 안 되거나 값이 틀린 크레딧 상품이 있어요. 열리는 화면에서 ‘점검하기’를 눌러 주세요.',
  url: MONEY_KINDS.cannot_pay.url,
}
/** The repair page takes one payment at a time; the log page shows a link for each. */
const SEVERAL_WITHOUT_CREDITS: Sentence = {
  body: '돈을 냈는데 크레딧을 못 받은 결제가 여러 건 있어요. 눌러서 하나씩 확인하고 넣어 주세요.',
  url: '/admin/audit',
}

export const MONEY_KIND_LIST = Object.keys(MONEY_KINDS) as MoneyKind[]

export const isMoneyKind = (kind: unknown): kind is MoneyKind =>
  typeof kind === 'string' && Object.hasOwn(MONEY_KINDS, kind)

/** The repair page with the payment already filled in. */
export const repairPage = (payment: string): string =>
  `${MONEY_KINDS.paid_no_credit.url}?q=${encodeURIComponent(payment)}`

/** What the owner reads about these cases, and where it leads. */
export function sentenceOf(kind: MoneyKind, cases: readonly string[]): Sentence {
  const { body, url } = MONEY_KINDS[kind]
  if (kind === 'paid_no_credit' && cases.length > 1) return SEVERAL_WITHOUT_CREDITS
  if (kind === 'paid_no_credit' && cases.length === 1) return { body, url: repairPage(cases[0]) }
  // '<pack>:<fault>' is one pack; everything else is the key, and then nobody can pay.
  if (kind === 'cannot_pay' && cases.length > 0 && cases.every((one) => one.includes(':'))) {
    return ONE_PACK_BROKEN
  }
  return { body, url }
}

/** What was told before: the cases of one line in the log and when it was written. */
export interface Told {
  cases: string[]
  at: number
}

/** What one look found: a kind and the single cases behind it (a payment, a day, a setting). */
export interface MoneyFinding {
  kind: MoneyKind
  cases: string[]
  /** true: this line told the same case under another number. */
  toldAs?: (id: string, line: Told) => boolean
}

// ── What a look asks for ──────────────────────────────────────────────────────

/** The questions of one look, in the words of the page that lists what was not read. */
export const MONEY_PARTS = {
  setup: '결제 설정',
  paid_list: '결제 목록',
  disputes: '카드사에 낸 취소 요청',
  sales: '첫 결제',
  members: '새 회원 수',
  ai_cost: 'AI 비용',
  answers: '나가지 못한 답',
  ai_account: 'AI 계정',
} as const

export type MoneyPart = keyof typeof MONEY_PARTS

// ── The limits ────────────────────────────────────────────────────────────────

export const NEW_MEMBERS_A_DAY = 20
const AI_COST_USD_MICRO = 10_000_000
const BROKEN_ANSWERS_A_DAY = 1

/** Every new account gets free credits, so many at once cost money. */
export const manyNew = (members: number): boolean => members > NEW_MEMBERS_A_DAY

export const aiCostsMore = (costUsdMicro: number, incomeUsdCents: number): boolean =>
  costUsdMicro > AI_COST_USD_MICRO && incomeUsdCents * 10_000 < costUsdMicro

export const manyBroken = (answers: number): boolean => answers > BROKEN_ANSWERS_A_DAY
