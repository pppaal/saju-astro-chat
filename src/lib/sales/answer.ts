// The check of what the sales AI wrote. Nothing it says reaches the admin page or a visitor unchecked:
//   - the card is a number from the list, or nothing is changed
//   - every number in a text stands in the facts it was given; counted words ("two people", "half") are not let through
//   - no promise of a sale, no proposal to touch prices, credits, payment or sign-in
// A text that fails is replaced by a sentence from code. `faults` names what failed, for the log, never the text.
import { z } from 'zod'
import type { Allowed } from './allowed'
import { PRODUCT_NAME, leakPeople } from './prompt'
import { SALES_PRODUCTS, type LeakPair, type SalesPlan, type SalesReport } from './types'

/** Longer than the prompt asks for, so that only a text that forgot its place fails. */
const LIMIT = { stuck: 320, cause: 320, week: 320, pickWhy: 240, proposal: 1400 } as const
type Part = keyof typeof LIMIT

/** Stands at the end of every proposal, whoever wrote it. */
export const HANDS_OFF =
  '가격, 크레딧, 결제, 환불, 로그인 규칙은 바꾸지 말고, 다 만든 뒤 화면을 먼저 보여 주세요.'

// ── Numbers ──────────────────────────────────────────────────────────────────────────────────────────────────────

const plain = (text: string) => text.normalize('NFKC').replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
const ISO_DAY = /(\d{4})-(\d{2})-(\d{2})/g
/** '2월 8일', '2월 8일~14일' */
const KOREAN_DAY = /(\d{1,2})월\s*(\d{1,2})일(?:\s*(?:~|-|부터)\s*(\d{1,2})일)?/g
const numbers = (text: string) => (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number)

/** Dates, percentages and counts are three things: the 14 of 14 February is not 14 people. */
function unknownNumber(text: string, facts: string): boolean {
  const days = new Set<string>()
  // The number of a card in the list is no fact either.
  const table = plain(facts)
    .replace(/^\d+\. /gm, '')
    .replace(ISO_DAY, (_all, year, month, day) => {
      days.add(`${year}-${month}-${day}`).add(`${Number(month)}-${Number(day)}`)
      return ' '
    })
  const shares = new Set(numbers((table.match(/\d+(?:\.\d+)?%/g) ?? []).join(' ')))
  const counts = new Set(numbers(table.replace(/\d+(?:\.\d+)?%/g, ' ')))
  let wrong = false
  const rest = plain(text)
    .replace(ISO_DAY, (day) => {
      wrong ||= !days.has(day)
      return ' '
    })
    .replace(KOREAN_DAY, (_all, month, first, last) => {
      for (const day of last ? [first, last] : [first])
        wrong ||= !days.has(`${Number(month)}-${Number(day)}`)
      return ' '
    })
    .replace(/(\d+(?:\.\d+)?)\s*(?:%|퍼센트|프로)/g, (_all, share) => {
      wrong ||= !shares.has(Number(share))
      return ' '
    })
  return wrong || /\d\s*배|분의\s*\d/.test(rest) || numbers(rest).some((n) => !counts.has(n))
}

const NATIVE =
  '(?:(?:열|스물|서른|마흔|쉰|예순|일흔|여든|아흔)\\s?)?(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)|열|스무|서른|마흔|쉰|예순|일흔|여든|아흔'
const SINO = '[일이삼사오육칠팔구]?[십백천만][일이삼사오육칠팔구십백천만]*'
const COUNTED = [
  new RegExp(`(?:^|[^가-힣])(?:${NATIVE})\\s?(?:명|건|배|개|달러|퍼센트)`, 'g'),
  new RegExp(`(?:^|[^가-힣])(?:수|몇\\s?)?(?:${SINO})\\s?(?:명|건|배|개|달러|퍼센트|사람)`, 'g'),
  /(?:^|[^가-힣])[일이삼사오육칠팔구]\s?(?:퍼센트|달러)/g,
  new RegExp(`(?:^|[^가-힣])(?:${NATIVE})\\s?번\\s?(?:팔|샀|결제|눌)`, 'g'),
  /(?:두세|서너|너덧|대여섯|예닐곱)\s?(?:명|건|배|개|사람)/g,
  /(?:(?:두|세|네) 사람|(?:^|[^가-힣])(?:둘|셋|넷))(?:만|뿐|밖에|이\s?[^.]{0,12}(?:눌|샀|왔|멈|갔|봤|결제|로그인))/g,
  /절반|반토막|(?:^|\s)반(?:밖에|도 (?:안|못)|쯤| 넘| 정도)|열에 [가-힣]|[일이삼사오육칠팔구십백천만]\s?분의\s?[가-힣]/g,
]
/** "Not one" says 0, and "one button" counts nobody. */
const NOT_COUNTED = /(?:한|단 한) (?:명|건)도|한 개/g

function countedWord(text: string): boolean {
  const rest = plain(text).replace(NOT_COUNTED, ' ')
  return COUNTED.some((pattern) => rest.search(pattern) >= 0)
}

// ── What it must not say ─────────────────────────────────────────────────────────────────────────────────────────

const MORE = '팔|늘|오르|올라|오를|좋아|나아|많아|성공'
const PROMISE = [
  /(?:팔릴|늘|늘어날|오를|좋아질|나아질|많아질|성공할|\s살)\s?(?:거예요|거에요|것|겁니다|게 분명)/,
  /(?:으면|면|하면)\s[^.]{0,20}(?:팔려요|팔립니다|늘어요|늘어나요|늘어납니다|올라요|좋아져요|나아져요|많아져요)/,
  new RegExp(`(?:반드시|확실히|틀림없이|분명히?|무조건)\\s?[^.]{0,10}(?:${MORE})`),
  /보장/,
]
/** 'could be' is no promise. */
const MAYBE = /것일 수|것 같|것인지|것은 아니/g

/** Words between the thing and the verb that show it is about how the thing is explained. */
const ONLY_SHOWN = '(?:(?!안내|설명|글|문구|표시|창|화면|버튼|카드|보이|보여|때)(?:[^.]|\\.\\d))'
const CHANGED =
  '(?:내리|내려|낮추|낮춰|올리|올려|바꾸|바꿔|바꿉|바꿀|줄이|줄여|늘리|늘려|깎|조정|없애|없앤|추가하|추가해|만들|더 주|더 드|더 나눠|얹|싸게)'
const MONEY = [
  new RegExp(`(?:가격|값|요금|크레딧|팩|묶음|환불|결제)${ONLY_SHOWN}{0,14}${CHANGED}`),
  new RegExp(`(?:가격|값|요금|크레딧|팩|묶음)(?: 수)?[을를]${ONLY_SHOWN}{0,28}${CHANGED}`),
  /할인|쿠폰|세일|특가|공짜|무료로 (?:더 (?:주|드)|풀|바꾸|바꿔)/,
  /로그인(?:을|를| 규칙을| 과정을| 절차를)?\s?(?:없애|없앤|빼|건너뛰|안 해도 되게)|로그인 없이[^.]{0,20}게 (?:해|하)/,
]
/** Nothing here runs out, so no visitor is told to hurry. */
const HURRY = /오늘까지만|마감|한정|서두르|놓치지/
const TITLE = /(?:^|[^손])님(?![가-힣]*[을를] 위)|대표|사장|오너/
const LINK = /https?:|www\.|<\/?[a-z]|\]\(|```/i
/** The page itself says what was changed. The AI cannot know: the change is checked once more after it has written. */
const CHANGE = /카드[^.]{0,20}(?:바꿨|바꾸었|바꿉니다|바꿔 (?:놨|뒀|두었)|바뀌었|바꿀게요|교체)/

export type Fault =
  | 'empty'
  | 'long'
  | 'number'
  | 'word'
  | 'promise'
  | 'money'
  | 'hurry'
  | 'title'
  | 'link'
  | 'change'

export function faultsOf(text: string, facts: string, limit = Infinity): Fault[] {
  const shown = text.normalize('NFKC')
  const sure = shown.replace(MAYBE, ' ')
  const tests: [Fault, boolean][] = [
    ['empty', !/[가-힣]/.test(shown)],
    ['long', shown.length > limit],
    ['number', unknownNumber(text, facts)],
    ['word', countedWord(text)],
    ['promise', PROMISE.some((pattern) => pattern.test(sure))],
    ['money', MONEY.some((pattern) => pattern.test(shown))],
    ['hurry', HURRY.test(shown)],
    ['title', TITLE.test(shown)],
    ['link', LINK.test(shown)],
    ['change', CHANGE.test(shown)],
  ]
  return tests.flatMap(([fault, found]) => (found ? [fault] : []))
}

// ── Sentences from code ──────────────────────────────────────────────────────────────────────────────────────────

const LOOK_AT: Record<LeakPair, string> = {
  got: '무료 결과가 나올 때까지 막히는 데가 없는지 봐 주세요.',
  pressed: '무료 결과를 끝까지 본 뒤 유료 버튼이 바로 보이는지 봐 주세요.',
  signin: '로그인 창에서 왜 로그인하는지 바로 알 수 있는지 봐 주세요.',
  checkout: '크레딧이 모자랄 때 뜨는 안내가 이해하기 쉬운지 봐 주세요.',
}

function biggestLeak(report: SalesReport) {
  const leaks = SALES_PRODUCTS.flatMap((product) => {
    const leak = report.leaks[product]
    return leak.kind === 'leak' ? [{ product, ...leak }] : []
  })
  const top = leaks.sort((a, b) => b.from - a.from)[0]
  if (!top) return null
  const people = leakPeople(top.at, report.products[top.product].last28.got)
  return {
    at: top.at,
    name: PRODUCT_NAME[top.product],
    counts: `${people.from}은 ${top.from}명, ${people.to}은 ${top.to}명이에요.`,
  }
}

type Analysis = Pick<SalesPlan, 'stuck' | 'cause' | 'week'>

function codeAnalysis(report: SalesReport): Analysis {
  const leak = biggestLeak(report)
  if (leak)
    return {
      stuck: `${leak.name}에서 막혔어요. ${leak.counts}`,
      cause: '숫자로는 어디서 멈췄는지만 보여요. 왜 멈췄는지는 아직 몰라요.',
      week: `휴대폰으로 ${leak.name} 화면을 열어 손님처럼 가 보세요. ${LOOK_AT[leak.at]}`,
    }
  const { visitors } = report.site.last7
  const wait = '아무것도 바꾸지 말고 한 주 더 세어 봐 주세요.'
  if (typeof visitors !== 'number')
    return {
      stuck: '못 읽은 숫자가 있어서 어디가 막혔는지 말할 수 없어요.',
      cause: '숫자를 읽지 못한 까닭은 아직 몰라요.',
      week: '내일 이 화면을 다시 열어 숫자가 보이는지 봐 주세요.',
    }
  return {
    stuck: `눈에 띄게 막힌 곳은 안 보여요. 지난 7일에 온 사람은 ${visitors}명이에요.`,
    cause: '온 사람이 적으면 안 팔린 것이 우연일 수 있어요. 아직 몰라요.',
    week: wait,
  }
}

function codeProposal(report: SalesReport): string {
  const leak = biggestLeak(report)
  return leak
    ? `${leak.name} 화면을 휴대폰 크기로 열어 손님처럼 직접 가 봐 주세요. 지난 28일에 ${leak.counts} ${LOOK_AT[leak.at]} 손님이 멈출 만한 곳을 하나만 찾아 고쳐 주세요. 고치기 전과 뒤의 화면을 나란히 보여 주면 다 된 거예요.`
    : '무료로 볼 수 있는 상품 하나를 소개하는 짧은 글을 영어로 써 주세요. 손님이 그 화면에서 실제로 보는 것만 써 주세요. 없는 후기나 숫자는 지어내지 마세요. 한국어 뜻도 함께 보여 주면 다 된 거예요.'
}

/** The AI may have picked well and only explained it badly. */
const WHY_FROM_CODE = '시험해 보려고 골랐어요. AI가 쓴 까닭은 확인을 통과하지 못해서 뺐어요.'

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
  given: { facts: string; allowed: readonly Allowed[]; report: SalesReport }
): Checked | null {
  const parsed = answerSchema.safeParse(raw)
  if (!parsed.success) return null
  const answer = parsed.data
  if (!answer.stuck && !answer.cause && !answer.week && !answer.proposal) return null

  const faults: string[] = []
  const fine = (part: Part) => {
    const found = faultsOf(answer[part], given.facts, LIMIT[part])
    faults.push(...found.map((fault) => `${part}:${fault}`))
    return found.length === 0
  }
  // All three are looked at, so that the log names every fault.
  const analysis = (['stuck', 'cause', 'week'] as const).map(fine).every(Boolean)
  const proposal = fine('proposal')
  const pick = given.allowed.find(({ n }) => n === answer.pick) ?? null
  if (!pick && answer.pick !== 0) faults.push('pick')
  const why = pick !== null && fine('pickWhy')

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
