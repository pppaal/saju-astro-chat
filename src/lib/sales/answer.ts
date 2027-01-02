// The check of what the sales AI wrote. Nothing it says reaches the admin page or a visitor unchecked:
//   - what to change is a number from the list, or nothing is changed
//   - the work order is a number from the list, or the most urgent one is taken
//   - every number means what it means in the report, and only what the leak rule found is called stuck (claims.ts)
//   - whether a change helped is judged in code, so no text may say it
//   - no promise of a sale, no proposal to touch prices, credits, payment or sign-in, nothing invented (wording.ts)
// A text that fails is replaced by a sentence from code. `faults` names what failed, for the log, never the text.
import { z } from 'zod'
import type { Allowed } from './allowed'
import { countedWord, missesLeak, wrongLeak, wrongNumber, wrongSetup, type Given } from './claims'
import { leakPeople, PRODUCT_NAME } from './names'
import { SALES_PRODUCTS, type LeakPair, type SalesPlan, type SalesReport } from './types'
import {
  claimsProof,
  guesses,
  hurries,
  invents,
  links,
  praises,
  promises,
  speaksOfChange,
  touchesMoney,
} from './wording'
import type { OrderChoice } from './workOrders'

/** Longer than the prompt asks for, so that only a text that forgot its place fails. */
const LIMIT = { stuck: 320, cause: 320, week: 320, pickWhy: 240 } as const
type Part = keyof typeof LIMIT

export type Fault =
  | 'empty'
  | 'long'
  | 'number'
  | 'word'
  | 'leak'
  | 'promise'
  | 'money'
  | 'hurry'
  | 'fact'
  | 'title'
  | 'link'
  | 'change'
  | 'proof'
  | 'setup'

const named = (tests: readonly [Fault, boolean][]): Fault[] =>
  tests.flatMap(([fault, found]) => (found ? [fault] : []))

/** What is wrong with the words of a text, whatever the numbers are. */
export function wordFaults(text: string, limit = Infinity): Fault[] {
  const shown = text.normalize('NFKC')
  return named([
    ['empty', !/[가-힣]/.test(shown)],
    ['long', shown.length > limit],
    ['word', countedWord(shown)],
    ['promise', promises(shown)],
    ['money', touchesMoney(shown)],
    ['hurry', hurries(shown)],
    ['fact', invents(shown)],
    ['title', praises(shown)],
    ['link', links(shown)],
    ['change', speaksOfChange(shown)],
    ['proof', claimsProof(shown)],
  ])
}

/** What is wrong with one text. `given`: what its writer had read. */
export function faultsOf(text: string, given: Given, limit = Infinity): Fault[] {
  const shown = text.normalize('NFKC')
  return [
    ...wordFaults(text, limit),
    ...named([
      ['number', wrongNumber(shown, given)],
      ['leak', wrongLeak(shown, given)],
      ['setup', wrongSetup(shown, given)],
    ]),
  ]
}

// ── Sentences from code ──────────────────────────────────────────────────────────────────────────────────────────

const WATCH: Record<LeakPair, string> = {
  got: '온 사람이 무료 결과까지 보는지 한 주 더 세어 봐요.',
  pressed: '무료 결과를 본 사람이 다음 단계로 가는지 한 주 더 세어 봐요.',
  signin: '로그인 창을 본 사람이 로그인까지 가는지 한 주 더 세어 봐요.',
  checkout: '크레딧이 모자란 사람이 결제 창까지 가는지 한 주 더 세어 봐요.',
}

/** The one where the most people stopped. */
export function biggestLeak(report: SalesReport) {
  const leaks = SALES_PRODUCTS.flatMap((product) => {
    const leak = report.leaks[product]
    return leak.kind === 'leak' ? [{ product, ...leak }] : []
  })
  const top = leaks.sort((a, b) => b.from - b.to - (a.from - a.to))[0]
  if (!top) return null
  const people = leakPeople(top.at, top.product, report.products[top.product].last28)
  return {
    at: top.at,
    name: PRODUCT_NAME[top.product],
    counts: `${people.from}은 ${top.from}명, ${people.to}은 ${top.to}명이에요.`,
  }
}

/** What is known when nothing is stuck for sure. An unknown is not good news. */
function withoutLeak(report: SalesReport): 'unread' | 'unknown' | 'fine' {
  const kinds = SALES_PRODUCTS.map((product) => report.leaks[product].kind)
  if (kinds.includes('unread') || typeof report.site.last7.visitors !== 'number') return 'unread'
  return kinds.every((kind) => kind === 'ok') ? 'fine' : 'unknown'
}

/** The hours when no button of the site worked lower every number after the first step. */
const DEAD_BUTTONS_TEXT =
  '지난 28일에는 사이트 버튼이 안 눌린 시간이 있었어요. 그래서 숫자가 실제보다 적어요.'
const withDeadButtons = (report: SalesReport, text: string) =>
  report.windows.last28.deadButtons ? `${text} ${DEAD_BUTTONS_TEXT}` : text

type Analysis = Pick<SalesPlan, 'stuck' | 'cause' | 'week'>

function codeAnalysis(report: SalesReport): Analysis {
  const leak = biggestLeak(report)
  if (leak)
    return {
      stuck: `${leak.name}에서 막힌 것 같아요. 지난 28일에 ${leak.counts}`,
      cause: withDeadButtons(
        report,
        '숫자로는 어디서 멈췄는지만 보여요. 왜 멈췄는지는 아직 몰라요.'
      ),
      week: `이번 주에는 ${leak.name} 하나만 지켜봐요. ${WATCH[leak.at]}`,
    }
  const known = withoutLeak(report)
  if (known === 'unread')
    return {
      stuck: '못 읽은 숫자가 있어서 어디가 막혔는지 말할 수 없어요.',
      cause: '숫자를 읽지 못한 까닭은 아직 몰라요.',
      week: '내일 숫자를 다시 읽어 봐요.',
    }
  const visitors = `지난 7일에 온 사람은 ${report.site.last7.visitors}명이에요.`
  return {
    stuck:
      known === 'fine'
        ? `눈에 띄게 막힌 곳은 안 보여요. ${visitors}`
        : `어디가 막혔는지 아직 몰라요. ${visitors}`,
    cause: withDeadButtons(
      report,
      known === 'fine'
        ? '안 팔린 것이 우연일 수도 있어요. 숫자로는 까닭을 아직 몰라요.'
        : '온 사람이 적거나 세기 시작한 지 얼마 안 돼서 그래요.'
    ),
    week: '이번 주에는 온 사람 수만 지켜봐요. 한 주 더 세어 봐요.',
  }
}

/** The AI may have picked well and only explained it badly. */
const WHY_FROM_CODE = '시험해 보려고 골랐어요. AI가 쓴 까닭은 틀린 데가 있어서 뺐어요.'

// ── The check ────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Checked extends Analysis {
  pick: Allowed | null
  pickWhy: string
  order: OrderChoice
  fromCode: SalesPlan['fromCode']
  faults: string[]
}

const text = z.string().catch('')
const answerSchema = z.looseObject({
  stuck: text,
  cause: text,
  week: text,
  pick: z.number().int().catch(-1),
  pickWhy: text,
  order: z.number().int().catch(-1),
})

/** null: this is no answer. `orders` is never empty, the most urgent one first. */
export function checkAnswer(
  raw: unknown,
  given: Given & { allowed: readonly Allowed[]; orders: readonly OrderChoice[] }
): Checked | null {
  const parsed = answerSchema.safeParse(raw)
  if (!parsed.success) return null
  const answer = parsed.data
  if (!answer.stuck && !answer.cause && !answer.week) return null

  const faults: string[] = []
  const fine = (part: Part) => {
    const found = faultsOf(answer[part], given, LIMIT[part])
    if (part === 'stuck' && !found.includes('leak') && missesLeak(answer.stuck, given))
      found.push('leak')
    if (part === 'cause' && answer.cause && !guesses(answer.cause)) found.push('fact')
    faults.push(...found.map((fault) => `${part}:${fault}`))
    return found.length === 0
  }
  // All three are looked at, so that the log names every fault.
  const analysis = (['stuck', 'cause', 'week'] as const).map(fine).every(Boolean)
  const listed = given.allowed.find(({ n }) => n === answer.pick) ?? null
  if (!listed && answer.pick !== 0) faults.push('pick')
  const why = listed !== null && fine('pickWhy')
  // Nothing it said about the numbers held, so its choice does not rest on them either.
  const pick = why || analysis ? listed : null

  const order = given.orders.find(({ n }) => n === answer.order)
  if (!order) faults.push('order')

  const { stuck, cause, week } = analysis ? answer : codeAnalysis(given.report)
  return {
    stuck: stuck.trim(),
    cause: cause.trim(),
    week: week.trim(),
    pick,
    pickWhy: why ? answer.pickWhy.trim() : WHY_FROM_CODE,
    order: order ?? given.orders[0],
    fromCode: [
      ...(analysis ? [] : (['analysis'] as const)),
      ...(order ? [] : (['order'] as const)),
    ],
    faults,
  }
}
