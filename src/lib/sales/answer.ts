// The check of what the sales AI wrote. Nothing it says reaches the admin page or a visitor unchecked:
//   - the card is a number from the list, or nothing is changed
//   - every number means what it means in the report, and only what the leak rule found is called stuck (claims.ts)
//   - no promise of a sale, no proposal to touch prices, credits, payment or sign-in, nothing invented (wording.ts)
// A text that fails is replaced by a sentence from code. `faults` names what failed, for the log, never the text.
import { z } from 'zod'
import type { Allowed } from './allowed'
import { countedWord, missesLeak, wrongLeak, wrongNumber, type Given } from './claims'
import { leakPeople, PRODUCT_NAME } from './names'
import { SALES_PRODUCTS, type LeakPair, type SalesPlan, type SalesReport } from './types'
import {
  guesses,
  hurries,
  invents,
  links,
  praises,
  promises,
  speaksOfChange,
  touchesMoney,
} from './wording'

/** Longer than the prompt asks for, so that only a text that forgot its place fails. */
const LIMIT = { stuck: 320, cause: 320, week: 320, pickWhy: 240, proposal: 1400 } as const
type Part = keyof typeof LIMIT

/** Stands at the end of every proposal, whoever wrote it. */
const HANDS_OFF =
  '가격, 크레딧, 결제, 환불, 로그인 규칙은 바꾸지 말고, 다 만든 뒤 화면을 먼저 보여 주세요.'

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

/** What is wrong with one text. `given`: what its writer had read. */
export function faultsOf(text: string, given: Given, limit = Infinity): Fault[] {
  const shown = text.normalize('NFKC')
  const tests: [Fault, boolean][] = [
    ['empty', !/[가-힣]/.test(shown)],
    ['long', shown.length > limit],
    ['number', wrongNumber(shown, given)],
    ['word', countedWord(shown)],
    ['leak', wrongLeak(shown, given)],
    ['promise', promises(shown)],
    ['money', touchesMoney(shown)],
    ['hurry', hurries(shown)],
    ['fact', invents(shown)],
    ['title', praises(shown)],
    ['link', links(shown)],
    ['change', speaksOfChange(shown)],
  ]
  return tests.flatMap(([fault, found]) => (found ? [fault] : []))
}

// ── Sentences from code ──────────────────────────────────────────────────────────────────────────────────────────

const LOOK_AT: Record<LeakPair, string> = {
  got: '무료 결과가 나올 때까지 막히는 데가 없는지 봐 주세요.',
  pressed: '끝까지 본 뒤 다음에 누를 버튼이 바로 보이는지 봐 주세요.',
  signin: '로그인 창에서 왜 로그인하는지 바로 알 수 있는지 봐 주세요.',
  checkout: '크레딧이 모자랄 때 뜨는 안내가 이해하기 쉬운지 봐 주세요.',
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
      week: `휴대폰으로 ${leak.name} 화면을 열어 손님처럼 가 보세요. ${LOOK_AT[leak.at]}`,
    }
  const known = withoutLeak(report)
  if (known === 'unread')
    return {
      stuck: '못 읽은 숫자가 있어서 어디가 막혔는지 말할 수 없어요.',
      cause: '숫자를 읽지 못한 까닭은 아직 몰라요.',
      week: '내일 이 화면을 다시 열어 숫자가 보이는지 봐 주세요.',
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
    week: '아무것도 바꾸지 말고 한 주 더 세어 봐 주세요.',
  }
}

function codeProposal(report: SalesReport): string {
  const leak = biggestLeak(report)
  return leak
    ? withDeadButtons(
        report,
        `${leak.name} 화면을 휴대폰 크기로 열어 손님처럼 직접 가 봐 주세요. 지난 28일에 ${leak.counts}`
      ) +
        ` ${LOOK_AT[leak.at]} 손님이 멈출 만한 곳을 한 군데만 찾아 고쳐 주세요. 고치기 전과 뒤의 화면을 나란히 보여 주면 다 된 거예요.`
    : '무료로 볼 수 있는 상품 하나를 소개하는 짧은 글을 영어로 써 주세요. 손님이 그 화면에서 실제로 보는 것만 써 주세요. 없는 후기나 숫자는 지어내지 마세요. 한국어 뜻도 함께 보여 주면 다 된 거예요.'
}

/** The AI may have picked well and only explained it badly. */
const WHY_FROM_CODE = '시험해 보려고 골랐어요. AI가 쓴 까닭은 틀린 데가 있어서 뺐어요.'

// ── The check ────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Checked extends Analysis {
  proposal: string
  pick: Allowed | null
  pickWhy: string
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
  proposal: text,
})

/** null: this is no answer. */
export function checkAnswer(
  raw: unknown,
  given: Given & { allowed: readonly Allowed[] }
): Checked | null {
  const parsed = answerSchema.safeParse(raw)
  if (!parsed.success) return null
  const answer = parsed.data
  if (!answer.stuck && !answer.cause && !answer.week && !answer.proposal) return null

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
  const proposal = fine('proposal')
  const listed = given.allowed.find(({ n }) => n === answer.pick) ?? null
  if (!listed && answer.pick !== 0) faults.push('pick')
  const why = listed !== null && fine('pickWhy')
  // Nothing it said about the numbers held, so its choice does not rest on them either.
  const pick = why || analysis ? listed : null

  const { stuck, cause, week } = analysis ? answer : codeAnalysis(given.report)
  return {
    stuck: stuck.trim(),
    cause: cause.trim(),
    week: week.trim(),
    proposal: `${(proposal ? answer.proposal : codeProposal(given.report)).trim()} ${HANDS_OFF}`,
    pick,
    pickWhy: why ? answer.pickWhy.trim() : WHY_FROM_CODE,
    fromCode: [
      ...(analysis ? [] : (['analysis'] as const)),
      ...(proposal ? [] : (['proposal'] as const)),
    ],
    faults,
  }
}
