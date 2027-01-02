// The money alarms: their one sentence, the page behind it and their limits. Pure; the log page of the
// admin reads it in the browser. The sentence is all that reaches the phone: no amount, no name, no
// address and no text of an error.

export type MoneyKind =
  | 'cannot_pay'
  | 'paid_no_credit'
  | 'dispute'
  | 'first_sale'
  | 'gift_rush'
  | 'broken_answers'
  | 'ai_account'

const HOUR = 60 * 60 * 1000

interface MoneyAlert {
  body: string
  url: string
  /** The same case is told again after this long, if it is still there. null: once and never again. */
  againAfterMs: number | null
}

/** A fault that lasts is told again after a week, not every day. */
const WHILE_BROKEN = 7 * 24 * HOUR
/** Several looks see the same 24 hours, and the cost of a day is looked at until the next day ends. */
const ONCE_A_DAY = 20 * HOUR
const ONCE_IN_TWO_DAYS = 48 * HOUR

export const MONEY_KINDS: Record<MoneyKind, MoneyAlert> = {
  cannot_pay: {
    body: '지금 손님이 결제를 못 하고 있을 수 있어요. 눌러서 결제 설정을 확인해 주세요.',
    url: '/admin/revenue',
    againAfterMs: WHILE_BROKEN,
  },
  paid_no_credit: {
    body: '돈을 냈는데 크레딧을 못 받은 손님이 있어요. 눌러서 넣어 주세요.',
    url: '/admin/reconcile',
    againAfterMs: null,
  },
  dispute: {
    body: '손님이 카드사에 결제를 취소해 달라고 했어요. 답할 날짜가 있으니 눌러서 확인해 주세요.',
    url: '/admin/webhooks',
    againAfterMs: null,
  },
  first_sale: {
    body: '첫 결제가 들어왔어요. 축하해요.',
    url: '/admin/revenue',
    againAfterMs: null,
  },
  gift_rush: {
    body: '새 회원이 갑자기 늘었거나 AI 비용이 들어온 돈보다 커요. 눌러서 확인해 주세요.',
    url: '/admin',
    againAfterMs: ONCE_IN_TWO_DAYS,
  },
  broken_answers: {
    body: '답이 제대로 나가지 않아 크레딧을 돌려준 일이 여러 번 있었어요. 눌러서 확인해 주세요.',
    url: '/admin/dashboard',
    againAfterMs: ONCE_A_DAY,
  },
  ai_account: {
    body: 'AI 계정에 돈이 떨어졌거나 문제가 있어요. 답이 안 나갈 수 있으니 확인해 주세요.',
    url: '/admin/automation',
    againAfterMs: WHILE_BROKEN,
  },
}

export const MONEY_KIND_LIST = Object.keys(MONEY_KINDS) as MoneyKind[]

export const isMoneyKind = (kind: unknown): kind is MoneyKind =>
  typeof kind === 'string' && Object.hasOwn(MONEY_KINDS, kind)

/** What one look found: a kind and the single cases behind it (a payment, a day, a setting). */
export interface MoneyFinding {
  kind: MoneyKind
  cases: string[]
}

const NEW_MEMBERS_A_DAY = 20
const AI_COST_USD_MICRO = 10_000_000
const BROKEN_ANSWERS_A_DAY = 1

/** Every new account gets free credits, so many at once cost money. */
export const manyNew = (members: number): boolean => members > NEW_MEMBERS_A_DAY

export const aiCostsMore = (costUsdMicro: number, incomeUsdCents: number): boolean =>
  costUsdMicro > AI_COST_USD_MICRO && incomeUsdCents * 10_000 < costUsdMicro

export const manyBroken = (answers: number): boolean => answers > BROKEN_ANSWERS_A_DAY
