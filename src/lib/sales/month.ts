// The look at a whole month: what was counted, what the changes did, and where our posts lead from here on.
//
// The code says what helped, what did not and what nobody can tell yet, out of its own verdicts. The AI reads the month,
// picks the direction and one bigger work order by their numbers, and gives its reason in words. After EMPTY_MONTHS it also
// has to propose another offer; nobody but the owner can take that. What fails the check is replaced by a sentence from
// code. Pure.
import { z } from 'zod'
import type { Allowed } from './allowed'
import { wordFaults } from './answer'
import { CARD_NAME } from './cards'
import { PROOF_VISITORS } from './leak'
import {
  FIXED_NAME,
  LABEL_NAME,
  PLACE_NAME,
  PRODUCT_NAME,
  VERDICT_NAME,
  VERDICT_WHY,
} from './names'
import {
  ABOUT_THE_SITE,
  HOW_TO_READ,
  NOT_TO_DO,
  NO_JARGON,
  SITE_HEAD,
  WHO_YOU_ARE,
  changeLines,
  choiceLines,
  fixedLines,
  orderLines,
  productLines,
  row,
  siteCells,
  todayText,
  wayLines,
} from './prompt'
import {
  DEAD_BUTTONS,
  LEAK_MIN_PEOPLE,
  SALES_PRODUCTS,
  YEAR_POSTS_UNTIL,
  type CardChange,
  type Count,
  type MonthCounts,
  type MonthRow,
  type PlanReason,
  type PostGoal,
  type SalesProduct,
  type SalesState,
} from './types'
import { daysSince, monthSpan, reviewDay } from './windows'
import { WORK_ORDERS, emptyMonths, type MonthOrderChoice } from './workOrders'
import { socialDayKey } from '@/lib/social/dayKey'

/** So many days after its day the review is written without the AI, or with parts that cannot be read. */
export const REVIEW_WAITS_DAYS = 3

// ── What a month was ─────────────────────────────────────────────────────────────────────────────────────────────

export type MonthSeen = Pick<MonthRow, 'month' | 'whole' | 'deadButtons' | 'counts'>

const countsIn = ({ products, site, labels }: MonthCounts): Count[] =>
  [...Object.values(products), site, ...Object.values(labels)].flatMap((of) => Object.values(of))

/** A part of the month could not be read. That can be over tomorrow. */
export const hasUnread = (counts: MonthCounts) => countsIn(counts).includes('unread')

export function monthSeen(month: string, counts: MonthCounts): MonthSeen {
  const { from, to } = monthSpan(month)
  return {
    month,
    counts,
    whole: !countsIn(counts).includes('new'),
    deadButtons:
      Date.parse(from) < Date.parse(DEAD_BUTTONS.to) &&
      Date.parse(to) > Date.parse(DEAD_BUTTONS.from),
  }
}

/** What was changed in the month, taken back or judged, with what is known about it now. */
export function changesIn(
  month: string,
  state: Pick<SalesState, 'changes' | 'fixed'>
): Pick<MonthRow, 'changes' | 'fixed'> {
  const { from, to } = monthSpan(month)
  const inside = (at?: string) =>
    at !== undefined && Date.parse(at) >= Date.parse(from) && Date.parse(at) < Date.parse(to)
  return {
    changes: state.changes
      .filter(({ at, undoneAt, verdict }) => [at, undoneAt, verdict?.at].some(inside))
      // Without the reason of that day: its numbers are old, and the row is kept for good.
      .map(({ at, place, from: was, to: is, start, undoneAt, verdict }) => ({
        at,
        place,
        from: was,
        to: is,
        ...(start && { start }),
        ...(undoneAt && { undoneAt }),
        ...(verdict && { verdict }),
      })),
    fixed: state.fixed
      .filter(({ at, undoneAt }) => [at, undoneAt].some(inside))
      .map(({ at, what, undoneAt }) => ({ at, what, ...(undoneAt && { undoneAt }) })),
  }
}

/** Nobody waits any longer for the AI or for a part that cannot be read. */
export const isLate = (now: Date) => {
  const day = reviewDay(socialDayKey(now).slice(0, 7))
  return daysSince(`${day}T12:00:00Z`, now) >= REVIEW_WAITS_DAYS
}

// ── What the code says about it ──────────────────────────────────────────────────────────────────────────────────

type Change = MonthRow['changes'][number]
const nameOf = ({ place, to }: Change) => `${PLACE_NAME[place]}, ‘${CARD_NAME[to]}’`
const reasonOf = ({ verdict }: Change): string => {
  if (!verdict) return '아직 지켜보고 있어요.'
  return verdict.is === 'cannot_tell'
    ? VERDICT_WHY[verdict.because]
    : `${VERDICT_NAME[verdict.is]}.`
}

/** Out of the verdicts alone, so nothing is called a help that is not one. */
export function verdictWords({
  changes,
  whole,
}: Pick<MonthRow, 'changes' | 'whole'>): Pick<MonthRow, 'helped' | 'failed' | 'unclear'> {
  const judged = (is: string) => changes.filter(({ verdict }) => verdict?.is === is)
  const open = changes.filter(
    ({ verdict, undoneAt }) =>
      (!verdict && !undoneAt) || verdict?.is === 'cannot_tell' || verdict?.is === 'too_few'
  )
  return {
    helped:
      judged('more')
        .map((change) => `${nameOf(change)}: 바꾼 뒤 늘었어요.`)
        .join(' ') || '숫자로 도움이 됐다고 할 만한 것은 아직 없어요.',
    failed:
      judged('fewer')
        .map(
          (change) =>
            `${nameOf(change)}: 바꾼 뒤 줄었어요.${change.undoneAt ? ' 그래서 되돌렸어요.' : ''}`
        )
        .join(' ') || '숫자로 나빠졌다고 할 만한 것은 없어요.',
    unclear:
      [
        ...open.map((change) => `${nameOf(change)}: ${reasonOf(change)}`),
        ...(whole ? [] : ['첫날부터 센 달이 아니라서 다른 달과 비교하지 않아요.']),
      ].join(' ') || '따로 더 지켜볼 것은 없어요.',
  }
}

// ── The request ──────────────────────────────────────────────────────────────────────────────────────────────────

export const MONTH_SYSTEM = `${WHO_YOU_ARE}

한 달에 한 번, 다 지나간 한 달의 숫자표를 읽고 두 가지를 정해요: 앞으로 한 달 동안 우리 글이 데려갈 곳 하나, 클로드가 할 큰 일 하나.

${ABOUT_THE_SITE}

# 표 읽는 법
${HOW_TO_READ}
- 첫날부터 세지 않은 달은 숫자가 실제보다 적어요. 그런 달은 표에 그렇게 적혀 있어요. 다른 달과 견주지 마세요.

# 생각하는 순서
1. 글을 보고 온 사람이 어디로 들어왔는지 봐요. 만화, 예시 그림, 프로필 링크로 온 사람이 글을 보고 온 사람이에요.
2. 그 사람들이 무료 결과까지 갔는지, 그다음에 사는 데로 가는 버튼을 누른 사람이 있는지 봐요. 오는 사람만 많고 아무도 더 안 가는 곳보다, 적게 와도 더 가는 곳이 나아요.
3. 사람이 ${LEAK_MIN_PEOPLE}명보다 적은 칸으로는 아무 결론도 내지 않아요.
4. 바꾼 것마다 붙은 판정을 그대로 믿어요.

# 글이 데려가는 곳 (pick)
번호 하나를 골라요. 고르면 만화와 프로필 링크가 그곳으로 데려가고, 한 달 동안 그대로예요. 0은 그대로 둔다는 뜻이고, 자주 맞는 답이에요.
- 한 주에 온 사람이 ${PROOF_VISITORS}명보다 적으면 숫자로는 거의 아무것도 증명할 수 없어요. 그때는 증거가 아니라 까닭을 보고 골라요. 까닭이 없으면 0이에요.
- 만화마다 자기 페이지: 만화를 보고 궁금해진 것을 바로 볼 수 있어요. 대신 사람이 여러 곳으로 흩어져요.
- 모두 2027 페이지: 한 번에 가장 많이 쓰는 상품이에요. 대신 만화 이야기와 멀 수 있고, 설날이 지나면 못 골라요.
- 모두 캘린더: 모든 사람이 무료로 끝까지 봐요. 대신 거기서는 파는 것이 없고, 한 걸음 더 가야 해요.

# 클로드가 할 큰 일 (order)
목록은 코드가 숫자를 보고 만들었고 급한 순서예요. 번호 하나를 꼭 골라요. 일의 내용과 숫자는 코드가 쓰니, 글에서 다시 말하지 마세요.

# 상품이나 값을 바꾸자는 제안 (proposal)
표에 '제안을 써요'라고 적혀 있을 때만 써요. 아니면 빈 글 ""이에요. 상품 하나를 이름으로 말하고, 그 상품의 값이나 담긴 것 가운데 바꿀 것 하나를 까닭과 함께 써요. 정하는 것은 운영하는 사람이니 "…어떨까요?"로 끝내요. 얼마로 할지는 쓰지 않아요.

# 하지 않는 것
${NOT_TO_DO}
- proposal 밖에서는 값, 크레딧, 결제, 로그인을 바꾸자고 하지 않아요.

# 글쓰기
- 짧은 한국어 해요체. 한 문장에 한 가지만. 표에 나온 상품 이름, 길 이름을 그대로 써요.
- ${NO_JARGON}
- 숫자를 쓰지 않아요. 숫자는 화면에 표로 나와요. 이름에 든 2027만 괜찮아요. "두 명", "절반"처럼 말로 쓴 수도 안 돼요.
- "늘었다", "줄었다", "가장 많다", "더 많다", "…보다"처럼 견주는 말도 쓰지 않아요.
- 도움이 된 것, 안 된 것, 아직 모르는 것은 코드가 따로 써요. 다시 쓰지 마세요.
- "바꿨어요"라고 쓰지 않아요. 바뀐 것은 화면이 따로 보여 줘요.
- why에는 왜 그곳으로 데려가는지, 그대로 두면 왜 그대로인지를 써요.

좋은 글:
- why. 좋음: "만화를 본 사람이 그 이야기와 이어지는 것을 바로 볼 수 있어서 이렇게 데려가요. 더 나은지는 아직 아무도 몰라요."
- why. 좋음: "방향을 정한 지 얼마 안 돼서 그대로 둬요. 글을 보고 온 사람이 아직 적어요."
- proposal. 좋음: "타로에서 사는 데까지 간 사람이 있는데 아무도 안 샀어요. 타로의 값을 다시 정해 보면 어떨까요?"

# 답의 모양
아래 JSON 하나만 내요. 앞뒤에 다른 말, 표시, 링크를 붙이지 않아요.
{"pick":0,"why":"그 번호를 고른 까닭, 또는 그대로 두는 까닭. 1~2문장","order":1,"proposal":""}`

export interface MonthInput {
  seen: MonthSeen & Pick<MonthRow, 'changes' | 'fixed'>
  /** The month before it, or null when nobody counted it. */
  before: MonthSeen | null
  /** What is kept of older months, newest first. */
  rows: readonly MonthRow[]
  /** The orders the weeks have given (SalesState.orders). */
  given: SalesState['orders']
  /** Where the posts lead today. */
  goal: PostGoal
  allowed: readonly Allowed[]
  /** Never empty. */
  orders: readonly MonthOrderChoice[]
  reason: PlanReason
  now: Date
}

const monthText = (month: string) => {
  const [year, number] = month.split('-').map(Number)
  return `${year}년 ${number}월`
}

const noteOf = ({ whole, deadButtons }: MonthSeen): string =>
  (whole ? '' : ' 첫날부터 센 달이 아니에요. 다른 달과 견주지 않아요.') +
  (deadButtons ? ' 버튼이 죽어 있던 시간이 들어 있어요.' : '')

const MOST_ROWS = 6

/** Two months stand side by side only when both were counted from their first day. */
const comparable = ({ seen, before }: Pick<MonthInput, 'seen' | 'before'>): MonthSeen | null =>
  seen.whole && before?.whole ? before : null

const isEmpty = ({ seen, rows }: Pick<MonthInput, 'seen' | 'rows'>) =>
  emptyMonths([seen, ...rows]) !== null

/** The whole user message. */
export function monthFacts(input: MonthInput): string {
  const { seen, before, rows, given, goal, allowed, orders, now } = input
  const beside = comparable(input)
  const shown = beside ? [seen, beside] : [seen]
  const { from, to } = monthSpan(seen.month)
  const ordered = given.filter(({ at }) => at >= from && at < to)
  return [
    `${todayText(now)} 한 달에 한 번 하는 점검이에요.`,
    `이번에 보는 달: ${monthText(seen.month)}.${noteOf(seen)}`,
    before
      ? `그 전 달: ${monthText(before.month)}.${noteOf(before)}${beside ? '' : ' 그래서 표에 안 나와요.'}`
      : '그 전 달: 세어 둔 것이 없어요.',
    '',
    '## 사이트 전체',
    row(['달', ...SITE_HEAD.slice(1)]),
    ...shown.map((month) => row([monthText(month.month), ...siteCells(month.counts.site)])),
    ...shown.flatMap((month) => [
      '',
      `## 상품마다, ${monthText(month.month)}`,
      ...productLines((product) => month.counts.products[product]),
      '',
      `## 들어온 길마다, ${monthText(month.month)}`,
      ...wayLines(month.counts.labels),
    ]),
    '',
    '## 그 달에 바꾼 것과 판정',
    ...changeLines(seen.changes),
    '',
    '## 그 밖에 바뀐 것',
    ...fixedLines(seen.fixed),
    '',
    '## 그 달에 클로드에게 맡긴 일',
    ...(ordered.length > 0
      ? ordered.map(({ at, id }) => `- ${socialDayKey(new Date(at))} ${WORK_ORDERS[id].title}`)
      : ['없어요.']),
    '',
    '## 적어 둔 지난 달들',
    ...(rows.length > 0
      ? [
          row(['달', ...SITE_HEAD.slice(1), '그때 정한 곳']),
          ...rows
            .slice(0, MOST_ROWS)
            .map((old) =>
              row([
                monthText(old.month) + (old.whole ? '' : ' (첫날부터 안 셈)'),
                ...siteCells(old.counts.site),
                CARD_NAME[old.goal],
              ])
            ),
        ]
      : ['아직 없어요.']),
    '',
    '## 글이 데려가는 곳 (pick)',
    `지금: ${CARD_NAME[goal]}`,
    ...(socialDayKey(now) <= YEAR_POSTS_UNTIL
      ? [
          `${YEAR_POSTS_UNTIL}까지만 글이 2027 페이지로 갈 수 있어요. 그 뒤에는 코드가 캘린더로 데려가요.`,
        ]
      : []),
    ...choiceLines(
      allowed,
      '이번에는 0만 고를 수 있어요. 방향을 정한 지 얼마 안 됐거나, 글을 보고 온 사람이 아직 적거나, 얼마 전에 글을 보고 산 사람이 있어요.'
    ),
    '',
    '## 클로드가 할 큰 일 (order)',
    ...orderLines(orders),
    ...(isEmpty(input)
      ? ['', '## 제안을 써요', '두 달 내내 사람이 왔는데 하나도 안 팔렸어요. proposal을 꼭 써요.']
      : []),
  ].join('\n')
}

// ── The check ────────────────────────────────────────────────────────────────────────────────────────────────────

const LIMIT = { why: 320, proposal: 480 } as const

/** Numbers stand in the table beside the text, and no number of a month is checked in words. */
const DIGIT = /[0-9]/
const COMPARED =
  /늘었|줄었|늘고|줄고|많아졌|적어졌|올랐|떨어졌|(?:가장|제일|더) ?(?:많|적)|[가-힣]보다 /
const withoutNames = (text: string) =>
  [...Object.values(CARD_NAME), ...Object.values(LABEL_NAME), ...Object.values(PRODUCT_NAME)]
    .reduce((left, name) => left.replaceAll(name, '이름'), text.normalize('NFKC'))
    .replaceAll('2027', '')

function faultsIn(part: keyof typeof LIMIT, text: string): string[] {
  const left = withoutNames(text)
  const found: string[] = wordFaults(text, LIMIT[part])
  if (DIGIT.test(left)) found.push('number')
  if (COMPARED.test(left)) found.push('compared')
  return found
}

/** Prices and products are what it is about. Everything else about money stays closed here too. */
const OFFER = /(?:^|\s)값|가격|담긴|담는|팩|상품/
const CLOSED = /할인|쿠폰|공짜|반값|세일|무료로|환불|동의|로그인|구독|가입|선물/
function proposalFaults(text: string): string[] {
  const found = faultsIn('proposal', text).filter((fault) => fault !== 'money')
  const product = Object.values(PRODUCT_NAME).some((name) => text.includes(name))
  if (!product || !OFFER.test(text)) found.push('offer')
  if (CLOSED.test(text)) found.push('money')
  if (!/까요\?$/.test(text.trim())) found.push('question')
  return found
}

const PAID = SALES_PRODUCTS.filter((product) => product !== 'calendar')
/** The product that most people wanted to go on with. */
function codeProposal({ products }: MonthCounts): string {
  const wanted = (product: SalesProduct) => {
    const { pressed } = products[product]
    return typeof pressed === 'number' ? pressed : -1
  }
  const top = [...PAID].sort((a, b) => wanted(b) - wanted(a))[0]
  return `두 달 내내 사람이 왔는데 하나도 안 팔렸어요. ${PRODUCT_NAME[top]}의 값이나 담긴 것을 바꿔 보면 어떨까요? 정해 주시기 전에는 아무것도 안 바꿔요.`
}

const KEEPS = '글이 데려가는 곳은 그대로 둬요.'

export interface MonthChecked {
  words: Pick<MonthRow, 'why' | 'proposal' | 'fromCode'>
  pick: { card: PostGoal } | null
  order: MonthOrderChoice
  faults: string[]
}

/** What the code writes when the AI gave nothing. */
export const monthFromCode = (input: MonthInput): MonthChecked => ({
  words: {
    why: KEEPS,
    proposal: isEmpty(input) ? codeProposal(input.seen.counts) : '',
    fromCode: true,
  },
  pick: null,
  order: input.orders[0],
  faults: [],
})

const answerSchema = z.looseObject({
  pick: z.number().int().catch(-1),
  why: z.string().catch(''),
  order: z.number().int().catch(-1),
  proposal: z.string().catch(''),
})

/** null: this is no answer. */
export function checkMonth(raw: unknown, input: MonthInput): MonthChecked | null {
  const parsed = answerSchema.safeParse(raw)
  if (!parsed.success || !parsed.data.why) return null
  const answer = parsed.data
  const code = monthFromCode(input)

  const wrong = faultsIn('why', answer.why)
  const faults = wrong.map((fault) => `why:${fault}`)
  const listed = input.allowed.find(({ n }) => n === answer.pick) ?? null
  if (!listed && answer.pick !== 0) faults.push('pick')
  const order = input.orders.find(({ n }) => n === answer.order)
  if (!order) faults.push('order')

  // Nobody asked for one: it is left out without a word.
  const asked = isEmpty(input)
  const bad = asked ? proposalFaults(answer.proposal) : []
  faults.push(...bad.map((fault) => `proposal:${fault}`))

  const fine = wrong.length === 0
  return {
    words: {
      why: fine ? answer.why.trim() : KEEPS,
      proposal: asked && bad.length === 0 ? answer.proposal.trim() : code.words.proposal,
      fromCode: !fine || bad.length > 0,
    },
    // A direction for a month needs a reason that holds. The list of a month has no other place.
    pick: fine && listed ? { card: listed.card as PostGoal } : null,
    order: order ?? code.order,
    faults,
  }
}
