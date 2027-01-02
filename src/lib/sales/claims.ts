// Does a text of the sales AI say what the report says? A number is read together with what it stands for: the step, the
// product and the time. "47 people signed in" is refused although 47 is in the table, because 47 saw the window.
//
// How a number is read, and what the AI is told about it in prompt.ts:
//   step     the name right before the number ("온 사람은 ○명"), otherwise the verb after it ("○명이 왔어요")
//   subject  the last product or way in that the sentence names, otherwise the one of the sentence before, otherwise
//            the whole site
//   time     the last one named, otherwise the last 28 days; ways in, paying and answers are only counted over these
// What cannot be read this way is refused. It is replaced by a sentence from code, so a good sentence lost costs little.
import { socialDayKey } from '@/lib/social/dayKey'
import { CARD_NAME } from './cards'
import { LABEL_NAME, leakPeople, STEP_NAME, WINDOW_NAME } from './names'
import { PRODUCT_OF_PLACE } from './products'
import {
  CARD_PLACES,
  LABELS,
  LEAK_MIN_PEOPLE,
  SALES_PRODUCTS,
  SALES_WINDOWS,
  VALUES_AT,
  type Count,
  type CountedPlace,
  type Label,
  type LabelCounts,
  type LabelStep,
  type SalesProduct,
  type SalesReport,
  type SalesStep,
  type SiteStep,
  type WindowKey,
} from './types'

/** What the AI was given to read. */
export interface Given {
  facts: string
  report: SalesReport
}

/** One writing for digits and thousands. */
export const plain = (text: string) => text.normalize('NFKC').replace(/(\d),(?=\d{3}(?!\d))/g, '$1')

export const sentencesOf = (text: string) => plain(text).split(/(?<=[.!?…])\s+|\n+/)

/** Percent as the facts write it. With few people there is none: a share of a handful says nothing. */
export function share(part: Count, of: Count): number | 'few' | null {
  if (typeof part !== 'number' || typeof of !== 'number') return null
  if (of < LEAK_MIN_PEOPLE) return 'few'
  const percent = (100 * part) / of
  return percent > 0 && percent < 1 ? Number(percent.toFixed(1)) : Math.round(percent)
}

// ── The names in a text ──────────────────────────────────────────────────────────────────────────────────────────

/** Somebody came by one of our links, by searching and so on, or inside the browser of a social app. */
type Way = Label | 'app' | 'browser'
type Subject = SalesProduct | Way
const isProduct = (subject: Subject | null): subject is SalesProduct =>
  (SALES_PRODUCTS as readonly (Subject | null)[]).includes(subject)

/** Ways in whose name is a name and nothing else. "타로 만화" and "2027 예시 그림" are no products. */
const LINK_NAMES = LABELS.filter((label) => !['search', 'other', 'none'].includes(label))
const signOf = (i: number) => `‹${String.fromCharCode(97 + i)}›`
/** The text as it is read: every link by its sign. */
const read = (text: string) =>
  LINK_NAMES.reduce((left, label, i) => left.replaceAll(LABEL_NAME[label], signOf(i)), plain(text))
const WAYS: readonly [Way, string][] = [
  ...LINK_NAMES.map((label, i): [Way, string] => [label, signOf(i)]),
  ['search', '검색(?:으로|해서|에서)'],
  ['other', '다른 곳(?:으로|에서)(?= ?(?:온|들어온|왔))'],
  ['none', '어디서 왔는지 (?:모름|모르는)'],
  ['app', '앱 안(?:에서|으로)'],
  ['browser', '보통 브라우저(?:로|에서)'],
]

const PRODUCTS: readonly [SalesProduct, string][] = [
  ['tarot', '타로'],
  ['year', '2027 ?(?:년 ?)?(?:무료 ?)?(?:리포트|미리보기|페이지|화면)'],
  ['couple', '커플|궁합'],
  ['counselor', '상담사'],
  ['calendar', '캘린더|달력'],
]
const TIMES: readonly [WindowKey, string][] = [
  ['last7', '지난 7일'],
  ['prev7', '그 ?(?:전|앞) 7일'],
  ['last28', '지난 28일'],
  ['yesterday', '어제'],
  ['today', '오늘(?!의)'],
]

type Thing =
  | SalesStep
  | SiteStep
  | 'signedin'
  | 'known'
  | 'halted'
  | 'unknownSales'
  | 'dry'
  | 'goal'
  | 'shown'
  | 'clicked'
  | 'paying'
  | 'outside'
  | 'windows'
  | 'paid'
  | 'expired'
  | 'refused'
  | 'paidWithoutCredits'
  | 'failed'
  | 'missing'

const DID = (verbs: string) => `(?:${verbs})(?: 사람)?`
/** The first that fits at a place wins, so the longer one stands first. */
const THINGS: readonly [Thing, string][] = [
  ['inapp', `앱 안(?:이라|에서)[^.\\d]{0,16}?${DID('막힌|막혔|못 한|못 했')}`],
  ['known', '로그인했는지 아는 사람'],
  ['unclear', '로그인했는지 모르는 사람'],
  ['signin', `로그인 창(?:을|까지)? ?${DID('본|봤|간|갔')}`],
  ['stopped', `로그인(?:을|은)? ?${DID('안 한|안 했|하지 않은|하지 않았|못 한|못 했|하지 못')}`],
  ['signedin', `로그인(?:까지)? ?${DID('한|했')}(?!는지)`],
  ['paidWithoutCredits', '(?:돈을 냈는데 )?크레딧을 못 받은 결제'],
  ['failed', '(?:답을 못 줘서 )?크레딧을 돌려준 일'],
  ['missing', '(?:크레딧만 줄고 )?답이 안 남은 일'],
  ['windows', '열린 결제 창'],
  ['paid', '결제까지 끝난 (?:결제 )?창'],
  ['expired', '(?:시간이 지나 )?닫힌 (?:결제 )?창'],
  ['refused', '카드가 거절된 (?:결제 )?창'],
  ['paying', `유료 버튼을 ${DID('누른|눌렀')}`],
  ['outside', `앱 밖에서 열기를 ${DID('누른|눌렀')}`],
  ['used_paid', `산 크레딧을 ${DID('쓴|썼')}`],
  ['used', `크레딧을 ${DID('쓴|썼')}`],
  ['no_credits', `크레딧이 ${DID('모자란|모자랐|떨어진|떨어졌|부족한|부족했')}`],
  ['checkout', `결제 창(?:으로|까지|을|에)? ?${DID('간|갔|본|봤|연|열었')}`],
  ['got', `무료 결과(?:를|까지)? ?(?:끝까지 )?${DID('본|봤')}`],
  ['pressed', `다음 단계로 ?${DID('간|갔|넘어간|넘어갔')}`],
  ['unknownSales', '(?:어느 )?상품(?:을|인지) 모르는 판매'],
  ['dry', '판매 없이'],
  ['members', '새(?:로운)? 회원|새로 가입한 사람|가입했'],
  ['cents', '들어온 돈|돈이 들어왔|벌었'],
  ['buyers', '산 사람|샀|구매한 사람|구매했|결제한 사람|결제했'],
  ['sales', '팔린 팩|판매|팔렸|매출'],
  ['goal', '목표'],
  ['came', `${DID('온|들어온|찾아온|방문한')}(?<=사람)|왔|방문했`],
  ['halted', `${DID('멈춘|멈췄|멈춰')}`],
  ['shown', '본 사람|봤'],
  ['clicked', '누른 사람|눌렀'],
]

interface Mark {
  at: number
  end: number
  subject?: Subject
  time?: WindowKey
  thing?: Thing
  /** A number with its unit, or "not one". */
  n?: number
  unit?: string
  nobody?: boolean
}

// Starts at its first sign: with a space before it, it would swallow the year in the name of the report.
const NUMBER = '(\\$ ?)?(\\d+(?:\\.\\d+)?) ?(명|건|%|퍼센트|프로|달러|일|개|장|줄|번|가지|대)?'
const NOBODY = '(?:단 )?한 (?:명|건|사람)도|하나도|아무도'

const alternatives = (list: readonly (readonly [string, string])[]) =>
  list.map(([, pattern]) => `(${pattern})`).join('|')
const NAMES = new RegExp(
  [
    alternatives(PRODUCTS),
    alternatives(TIMES),
    alternatives(THINGS),
    alternatives(WAYS),
    `(${NOBODY})`,
    NUMBER,
  ].join('|'),
  'g'
)

function marksOf(sentence: string): Mark[] {
  return [...sentence.matchAll(NAMES)].map((match) => {
    const groups = match.slice(1)
    const mark: Mark = { at: match.index, end: match.index + match[0].length }
    const found = groups.findIndex((group) => group !== undefined)
    if (found < PRODUCTS.length) return { ...mark, subject: PRODUCTS[found][0] }
    let i = found - PRODUCTS.length
    if (i < TIMES.length) return { ...mark, time: TIMES[i][0] }
    i -= TIMES.length
    if (i < THINGS.length) return { ...mark, thing: THINGS[i][0] }
    i -= THINGS.length
    if (i < WAYS.length) return { ...mark, subject: WAYS[i][0] }
    if (i === WAYS.length) return { ...mark, n: 0, unit: '명', nobody: true }
    const [dollar, digits, unit] = groups.slice(-3)
    return { ...mark, n: Number(digits), unit: dollar ? '달러' : unit }
  })
}

// ── What the report says ─────────────────────────────────────────────────────────────────────────────────────────

const isStep = (thing: Thing): thing is SalesStep => Object.hasOwn(STEP_NAME, thing)

/** What is counted over the last 28 days only, for the whole site. */
function paysAndAnswers({ report }: Given, thing: Thing): Count[] {
  const { pay, answers } = report
  switch (thing) {
    case 'paying':
      return [pay.pressed]
    case 'outside':
      return [report.openedOutside]
    case 'windows':
      return [pay.windows.opened]
    case 'paid':
    case 'expired':
    case 'refused':
      return [pay.windows[thing]]
    case 'paidWithoutCredits':
      return [pay.paidWithoutCredits]
    case 'failed':
    case 'missing':
      return [answers[thing]]
    default:
      return []
  }
}

const STEP_OF_WAY: Partial<Record<Thing, LabelStep>> = {
  came: 'came',
  got: 'got',
  paying: 'pressed',
  signin: 'signin',
  checkout: 'checkout',
  sales: 'sold',
  sold: 'sold',
}
const wayCounts = ({ report }: Given, way: Way): LabelCounts =>
  way === 'app' || way === 'browser' ? report.inApp[way] : report.labels[way]

/** Everything the name can mean for a product, a way in, or the whole site. */
function valuesOf(given: Given, thing: Thing, subject: Subject | null, time: WindowKey): Count[] {
  const { report } = given
  const site = report.site[time]
  if (!subject) {
    switch (thing) {
      case 'came':
        return [site.visitors]
      case 'checkout':
      case 'members':
      case 'buyers':
      case 'sales':
      case 'cents':
        return [site[thing]]
      case 'unknownSales':
        return [report.unknownSales[time]]
      default:
        return time === 'last28' ? paysAndAnswers(given, thing) : []
    }
  }
  if (!isProduct(subject)) {
    const step = STEP_OF_WAY[thing]
    return step && time === 'last28' ? [wayCounts(given, subject)[step]] : []
  }
  const steps = report.products[subject][time]
  if (isStep(thing)) return [steps[thing]]
  const leak = report.leaks[subject]
  switch (thing) {
    case 'sales':
      return [steps.sold]
    case 'buyers':
      // One person can buy twice, so only these two are the same number.
      return steps.sold === 0 || steps.sold === 1 ? [steps.sold] : []
    case 'signedin':
      return leak.kind === 'leak' && leak.at === 'signin' && time === 'last28' ? [leak.to] : []
    case 'known':
      return leak.kind === 'leak' && leak.at === 'signin' && time === 'last28' ? [leak.from] : []
    default:
      return []
  }
}

const COUNTED_PLACES: CountedPlace[] = [...CARD_PLACES, 'year_top']
/** The cards of a product, or all, with the line on the 2027 page. Counted over the last 28 days and today. */
function cardsOf({ report }: Given, subject: Subject | null) {
  const productAt = (place: CountedPlace) =>
    place === 'year_top' ? 'year' : PRODUCT_OF_PLACE[place]
  return COUNTED_PLACES.filter((place) => !subject || productAt(place) === subject)
    .flatMap((place) => [...VALUES_AT[place]])
    .map((card) => report.cards[card])
}

// ── Days ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const ISO_DAY = /(\d{4})-(\d{2})-(\d{2})/g
/** '2월 8일', '2월 8일~14일', '2월 8일부터 2월 14일까지' */
const KOREAN_DAYS =
  /(\d{1,2})월 ?(\d{1,2})일(?:(?: ?[~-] ?|부터 )(?:(\d{1,2})월 ?)?(\d{1,2})일(?:까지)?)?/g

/** Every day must stand in the facts. Two that are one of the windows are read as its name. null: an unknown day. */
function withoutDays(text: string, { facts, report }: Given): string | null {
  const known = new Set([...facts.matchAll(ISO_DAY)].map(([day]) => day.slice(5)))
  const windows = new Map(
    SALES_WINDOWS.map((key) => {
      const { from, to } = report.windows[key]
      const day = (at: number) => socialDayKey(new Date(at)).slice(5)
      return [`${day(Date.parse(from))} ${day(Date.parse(to) - 1)}`, key]
    })
  )
  const pad = (n: string) => n.padStart(2, '0')
  let wrong = false
  const rest = text
    .replace(ISO_DAY, (day) => {
      wrong ||= !known.has(day.slice(5)) || !facts.includes(day)
      return ' '
    })
    .replace(KOREAN_DAYS, (_all, month, first, lastMonth, last) => {
      const from = `${pad(month)}-${pad(first)}`
      const to = last ? `${pad(lastMonth ?? month)}-${pad(last)}` : from
      wrong ||= !known.has(from) || !known.has(to)
      const key = windows.get(`${from} ${to}`)
      return key ? WINDOW_NAME[key] : ' '
    })
  return wrong ? null : rest
}

/** Months, weekdays, seasons, hours and lengths of time the facts do not name. */
const OTHER_TIMES = [
  /\d ?월|\d ?\/ ?\d|\d ?시(?:에|쯤|부터|까지|[\s.,]|$)|\d ?(?:주|달(?!러)|개월|년)/,
  /(?:^|[^가-힣])(?:일|이|삼|사|오|유|칠|팔|구|시|십일|십이)월(?:에|부터|까지|달|은|이|\s)/,
  /[월화수목금토일]요일|주말|평일|지난 ?주|지난 ?달|작년|올해|내년|이번 ?달(?:에|부터|은)[^.]*(?:줄|늘|팔|샀|왔|많|적)/,
  /(?:^|[^가-힣])(?:아침|저녁|새벽|오전|오후|한밤)|어제(?:저녁|밤)/,
  /사흘|나흘|닷새|엿새|이레|여드레|아흐레|열흘|보름/,
  /(?:^|\s)(?:한|두|세|석|네|넉|몇) ?달 ?(?:동안|째|전|뒤|후|내내|만에|넘|이 지)|(?:^|\s)(?:두|세|네|몇) ?주(?:\s|째|일|간)/,
  /(?:한 ?주|일주일|이틀|하루) ?(?:동안|째|전|내내|만에|연속)/,
  /설날|(?:^|\s)설\s|추석|크리스마스|성탄|연말|연초|새해|명절|휴일|연휴|추수감사|독립기념|블랙 ?프라이데이|[밸발]렌타인|방학|휴가/,
  /(?:^|\s)(?:봄|여름|가을|겨울)(?:이|에|철|이라|\s)|날씨/,
]
/** The report is called by its year. */
const YEAR_NAME = /2027 ?(?:년 ?)?(?=(?:무료 ?)?(?:리포트|미리보기|페이지|화면))/g

// ── Numbers ──────────────────────────────────────────────────────────────────────────────────────────────────────

const CHANCE = /우연|가능성|확률/
/** May stand between a name and its number. */
const FILLER =
  /^(?:[\s은는이가을를도만의:·,(]|으로|에는|에|모두|아직|약|겨우|고작|지금|동안|수는|수가|수)*$/
const SAME_PEOPLE = /^(?:이|은|가|도|만)?\s*(?:모두|전부|다)?\s*$/
const NOT_DONE = /(?:^|\s)(?:안|못) ?$/
/** Small numbers of things to do or to look at: "글 1개". */
const TASK_UNITS = /^(?:개|장|줄|번|가지|대)$/
/** Counted in pieces, not in people. */
const PIECES: readonly Thing[] = [
  'sales',
  'unknownSales',
  'sold',
  'windows',
  'paid',
  'expired',
  'refused',
  'paidWithoutCredits',
  'failed',
  'missing',
]

interface Place {
  subject: Subject | null
  time: WindowKey
  /** "온 사람은 지난 7일에 ○명, 그 전 7일에 ○명": the second number is about the same people. */
  thing: Thing | null
}

/** One sentence. `before`: what the sentences before it were about. */
function wrongInSentence(sentence: string, before: Place, given: Given): boolean {
  const marks = marksOf(sentence)
  const numbers = marks.filter((mark) => mark.n !== undefined)
  const { report } = given
  // Products, ways in and times may stand between a name and its number: "온 사람은 지난 7일에 ○명".
  const thingsOnly = marks
    .filter(({ subject, time }) => subject || time)
    .reduce(
      (text, { at, end }) => text.slice(0, at) + ' '.repeat(end - at) + text.slice(end),
      sentence
    )

  let last = marks.find((mark) => mark.thing)?.thing ?? before.thing
  const wrong = (number: Mark, i: number): boolean => {
    const start = numbers[i - 1]?.end ?? 0
    const stop = numbers[i + 1]?.at ?? sentence.length
    const earlier = marks.filter((mark) => mark.end <= number.at)
    const later = marks.filter((mark) => mark.at >= number.end && mark.at < stop)
    const nearest = <K extends 'subject' | 'time'>(key: K) =>
      earlier.findLast((mark) => mark[key])?.[key] ?? later.find((mark) => mark[key])?.[key]
    const own = nearest('subject') ?? null
    const subject = own ?? before.subject
    const time = nearest('time') ?? before.time
    const n = number.n as number

    if (number.unit === '%' || number.unit === '퍼센트' || number.unit === '프로')
      return wrongShare(number, subject)
    if (number.unit === '달러')
      return valuesOf(given, 'cents', null, time).every((cents) => cents !== Math.round(n * 100))
    if (number.unit === '일') {
      const since = [...given.facts.matchAll(/(\d+)일 지났어요/g)].map(([, days]) => Number(days))
      const dry = /판매 없이|안 팔|마지막으로 팔린|마지막 판매/.test(sentence)
      return dry ? n !== report.daysWithoutSale : !since.includes(n)
    }
    if (number.unit && TASK_UNITS.test(number.unit))
      return n > 3 || n < 1 || !Number.isInteger(n) || marks.some(({ thing }) => thing)
    if (number.unit !== '명' && number.unit !== '건') return true
    if (number.nobody && CHANCE.test(sentence)) return false

    // The name right before the number, else the verb after it, else the last name before it.
    const named = earlier.filter((mark) => mark.thing && mark.at >= start)
    const close = named.findLast((mark) => FILLER.test(thingsOnly.slice(mark.end, number.at)))
    const after = later.find((mark) => mark.thing)
    const mark = close ?? after ?? named.at(-1)
    const sameAgain = FILLER.test(
      thingsOnly.slice(start, number.at).replace(/^(?:이고|인데|이었고)/, '')
    )
    // "타로 만화 ○명": by that way came so many.
    const byWay = earlier.some((one) => one.at >= start && one.subject && !isProduct(one.subject))
    const thing = mark?.thing ?? (sameAgain ? last : null) ?? (byWay ? 'came' : null)
    if (!thing) return true
    last = thing
    // "○명이 안 왔어요" says something else than "○명이 왔어요".
    if (
      mark &&
      mark === after &&
      !number.nobody &&
      NOT_DONE.test(sentence.slice(number.end, mark.at))
    )
      return true
    // "창을 본 ○명이 로그인했어요" says two things about the same people.
    const alsoDid =
      mark &&
      mark === close &&
      after?.thing &&
      SAME_PEOPLE.test(thingsOnly.slice(number.end, after.at))
        ? after.thing
        : thing
    if (!isTrue(alsoDid, n, number.unit, { own, subject, time })) return true
    return !isTrue(thing, n, number.unit, { own, subject, time })
  }

  const isTrue = (
    thing: Thing,
    n: number,
    unit: string,
    { own, subject, time }: { own: Subject | null; subject: Subject | null; time: WindowKey }
  ): boolean => {
    if (thing === 'goal') return unit === '건' && n === 1
    if (n > 0 && (unit === '건') !== PIECES.includes(thing)) return false
    if (thing === 'shown' || thing === 'clicked') {
      const key = thing === 'shown' ? 'shown' : 'pressed'
      return time === 'last28' && cardsOf(given, subject).some((card) => card[key] === n)
    }
    if (thing === 'halted')
      return (
        isProduct(subject) &&
        /로그인 창/.test(sentence) &&
        valuesOf(given, 'stopped', subject, time).includes(n)
      )
    if (valuesOf(given, thing, subject, time).includes(n)) return true
    // A sentence without a subject can be about the whole site, whatever stood before it.
    return !own && valuesOf(given, thing, null, time).includes(n)
  }

  const wrongShare = (number: Mark, subject: Subject | null): boolean => {
    const n = number.n as number
    if (CHANCE.test(sentence)) return n !== report.noSaleChance
    // The facts have no share of a way in.
    if (subject && !isProduct(subject)) return true
    const things = marks.flatMap((mark) => mark.thing ?? [])
    const after = sentence.slice(number.end)
    if (/멈|안 |못 |지 않|나가|떠나/.test(after)) return true
    if (things.length > 0 && things.every((thing) => thing === 'shown' || thing === 'clicked'))
      return cardsOf(given, subject).every((card) => share(card.pressed, card.shown) !== n)
    if (things.length === 0 && /누른 비율/.test(sentence))
      return cardsOf(given, subject).every((card) => share(card.pressed, card.shown) !== n)
    return (subject ? [subject] : SALES_PRODUCTS).every((one) => {
      const leak = report.leaks[one]
      if (leak.kind !== 'leak' || share(leak.to, leak.from) !== n) return true
      const { from, to } = leakPeople(leak.at, one, report.products[one].last28)
      const both = marksOf(`${from} ${to}`).flatMap((mark) => mark.thing ?? [])
      return things.some((thing) => !both.includes(thing))
    })
  }

  return (
    numbers.some(wrong) ||
    saysNobodyWrongly(sentence, marks, before, given) ||
    saysTrendWrongly(sentence, marks, before, given)
  )
}

/** "온 사람이 없어요", "안 팔렸어요": a zero without a digit. */
function saysNobodyWrongly(sentence: string, marks: Mark[], before: Place, given: Given): boolean {
  if (CHANCE.test(sentence) || /하나도|아무도|한 (?:명|건|사람)도/.test(sentence)) return false
  const claims = marks.filter(({ thing, at, end }) => {
    if (!thing || thing === 'dry' || thing === 'goal' || thing === 'halted') return false
    if (thing === 'sales' && /(?:^|\s)안 ?$/.test(sentence.slice(0, at))) return true
    return /^(?:[이가은는도]| 수)? ?(?:지난 7일에는 |그 전 7일에는 |지난 28일에는 |오늘은 |어제는 )?(?:아직 |전혀 )?없(?:어요|었|습니다|고|는데|으니|어서)/.test(
      sentence.slice(end)
    )
  })
  return claims.some(({ thing }) => {
    const own = marks.find((mark) => mark.subject)?.subject ?? null
    const time = marks.findLast((mark) => mark.time)?.time ?? before.time
    if (thing === 'shown' || thing === 'clicked') return true
    return !valuesOf(given, thing as Thing, own ?? before.subject, time).includes(0)
  })
}

const MORE = /늘었|늘어났|많아졌|올랐|커졌/
const TREND = /늘었|늘어났|많아졌|올랐|커졌|줄었|줄어들었|적어졌|떨어졌|작아졌/g

/** "온 사람이 줄었어요": only when the last seven days and the seven before show it. */
function saysTrendWrongly(sentence: string, marks: Mark[], before: Place, given: Given): boolean {
  return [...sentence.matchAll(TREND)].some((match) => {
    if (/^[가-힣]?(?:는지|을지|다는 뜻)/.test(sentence.slice(match.index + match[0].length)))
      return false
    const mark = marks.findLast(({ thing, end }) => thing && end <= match.index)
    if (!mark?.thing || marks.some(({ time }) => time && time !== 'last7' && time !== 'prev7'))
      return true
    const own = marks.findLast(({ subject, end }) => subject && end <= match.index)?.subject
    const [now] = valuesOf(given, mark.thing, own ?? before.subject, 'last7')
    const [then] = valuesOf(given, mark.thing, own ?? before.subject, 'prev7')
    if (typeof now !== 'number' || typeof then !== 'number') return true
    return MORE.test(match[0]) ? now <= then : now >= then
  })
}

/** "무료 결과를 ○명이 봤어요" says the same as "무료 결과를 본 사람 ○명", and the names above know that order. */
const NUMBER_BETWEEN =
  /((?:무료 결과|로그인 창|결제 창|다음 단계)(?:를|을|로|으로|까지)) ?(\d+) ?명(?:이|은|만|도)? (봤|넘어갔|갔|열었)/g
const DOER: Record<string, string> = { 봤: '본', 넘어갔: '넘어간', 갔: '간', 열었: '연' }
const nameFirst = (text: string) =>
  text.replace(NUMBER_BETWEEN, (_all, what, n, did) => `${what} ${DOER[did]} 사람 ${n}명`)

/** A number, a day or a comparison the report does not hold. */
export function wrongNumber(text: string, given: Given): boolean {
  // The numbers in the names of cards are no claims, and a card "2027 미리보기" does not speak of the 2027 report.
  const names = Object.values(CARD_NAME).flatMap((name) => [name, name.replace(/ \(.*$/, '')])
  const rest = withoutDays(
    nameFirst(names.reduce((left, name) => left.replaceAll(name, '카드'), read(text))),
    given
  )
  if (rest === null) return true
  if (OTHER_TIMES.some((pattern) => pattern.test(rest.replace(YEAR_NAME, '')))) return true

  let place: Place = { subject: null, time: 'last28', thing: null }
  for (const sentence of rest.split(/(?<=[.!?…])\s+|\n+/)) {
    if (wrongInSentence(sentence, place, given)) return true
    const marks = marksOf(sentence)
    place = {
      subject: marks.findLast((mark) => mark.subject)?.subject ?? place.subject,
      time: marks.findLast((mark) => mark.time)?.time ?? place.time,
      thing: marks.findLast((mark) => mark.thing)?.thing ?? place.thing,
    }
  }
  return false
}

// ── Counted words ────────────────────────────────────────────────────────────────────────────────────────────────

const SMALL = '한|두|세|네|다섯|여섯|일곱|여덟|아홉'
const TENS = '열|스물|스무|서른|마흔|쉰|예순|일흔|여든|아흔'
const NATIVE = `(?:(?:${TENS}) ?)?(?:${SMALL})|${TENS}`
const SINO = '[일이삼사오육칠팔구]?[십백천만억][일이삼사오육칠팔구십백천만억]*'
const START = '(?:^|[^가-힣])'
const ALONE = '하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열'
const DOES = '팔|샀|산 |결제|눌|왔|멈|갔|봤|로그인|썼'
const COUNTED = [
  new RegExp(`${START}(?:${NATIVE}) ?(?:명|건|배|퍼센트|달러|원)`),
  new RegExp(`${START}(?:${NATIVE}) ?분(?:이|은|만|도| 중| 가운데)`),
  new RegExp(`${START}(?:${NATIVE}) 개(?:만|가|나)? ?(?:팔|샀)`),
  new RegExp(`${START}(?:수|몇 ?)?(?:${SINO})(?:여)? ?(?:명|건|배|개|달러|퍼센트|사람|분이|원)`),
  new RegExp(`${START}[일이삼사오육칠팔구] ?(?:퍼센트|달러)`),
  new RegExp(`${START}(?:${NATIVE}) ?번 ?(?:${DOES})`),
  /(?:두세|서너|너덧|네댓|네다섯|대여섯|예닐곱|여남은) ?(?:명|건|배|개|사람|분)/,
  // "두 사람의 생일" and "한 사람이 이틀 오면" count nobody.
  new RegExp(
    `${START}(?:(?:${TENS}) ?)?(?:세|네|다섯|여섯|일곱|여덟|아홉) 사람|${START}(?:${TENS}) 사람`
  ),
  new RegExp(`${START}(?:한|두) 사람(?: 중|[^.]{0,14}(?:${DOES}))`),
  new RegExp(
    `(?:사람|손님|회원|판매|팩)(?:은|는|이|가)? ?(?:${ALONE})(?:이에요|예요|뿐|입니다|밖에)`
  ),
  new RegExp(`${START}(?:${ALONE})(?:만|가|이|뿐)? ?(?:${DOES})`),
  new RegExp(`${START}(?:${ALONE}) ?(?:중|가운데) `),
  /절반|반토막|과반|(?:^|\s)반(?:(?:이|은|만|도)(?![가-힣])|밖에|쯤| ?이상| ?넘| ?정도)/,
  /대부분|대다수|거의 (?:모두|다 |모든|아무|전부)|태반|열에 [가-힣]/,
  /(?:^|\s)배(?:로|나|가| ?넘| ?이상)(?![가-힣])|갑절|곱절|\d ?배/,
  /(?:\d|(?:^|\s)[일이삼사오육칠팔구]) ?할(?:이|은|쯤|만|가| ?넘| ?이상)/,
  /[일이삼사오육칠팔구십백천만] ?분의 ?[가-힣]|분의 ?\d/,
]
/** "Not one" says 0, and that is checked as a number. */
const NOT_COUNTED = /(?:단 )?한 (?:명|건|사람)도/g

export function countedWord(text: string): boolean {
  const rest = plain(text).replace(NOT_COUNTED, ' ')
  return COUNTED.some((pattern) => pattern.test(rest))
}

// ── Where it is stuck ────────────────────────────────────────────────────────────────────────────────────────────

const STUCK = /막혔|막혀|막힌|막히|멈춰|멈췄|멈춘|멈추/
const UNKNOWN = /몰라요|모르겠|알 수 없|말할 수 없/
const NOTHING_SEEN = /(?:막힌|멈춘) (?:곳|데)[^.]{0,8}(?:안 보|없)/
const WORDS_OF = {
  got: /무료 결과/,
  pressed: /다음 단계|무료 결과|온 사람/,
  signin: /로그인/,
  checkout: /크레딧|결제/,
} as const

const subjectsIn = (text: string) => marksOf(read(text)).flatMap(({ subject }) => subject ?? [])

/** Only a product where the leak rule found something may be called stuck, and only at that step. */
export function wrongLeak(text: string, { report }: Given): boolean {
  return sentencesOf(text).some((sentence) => {
    if (!STUCK.test(sentence) || UNKNOWN.test(sentence) || NOTHING_SEEN.test(sentence)) return false
    return subjectsIn(sentence).some((subject) => {
      // Nobody looks for a leak in a way in.
      if (!isProduct(subject)) return true
      const leak = report.leaks[subject]
      if (leak.kind !== 'leak') return true
      const other = /로그인 창|로그인에서|결제 창|크레딧이 모자|크레딧이 떨어/.test(sentence)
      return other && !WORDS_OF[leak.at].test(sentence)
    })
  })
}

/** The answer to "where is it stuck" names a product that is, or says that nobody knows. */
export function missesLeak(text: string, { report }: Given): boolean {
  const leaks = SALES_PRODUCTS.filter((product) => report.leaks[product].kind === 'leak')
  if (leaks.length > 0)
    return !subjectsIn(text).some((subject) => isProduct(subject) && leaks.includes(subject))
  if (UNKNOWN.test(text)) return false
  return !NOTHING_SEEN.test(text) || SALES_PRODUCTS.some((p) => report.leaks[p].kind !== 'ok')
}

// ── Is paying set up right? ──────────────────────────────────────────────────────────────────────────────────────

const SETUP = /결제 ?설정|가격 ?설정/
const SET_RIGHT = /맞아|맞게|맞고|괜찮|문제(?:가|는)? ?없|이상(?:이|은)? ?없|제대로|정상/
const SET_WRONG = /틀|다르|달라|다른|잘못|꺼져|빠져|이상해|이상한|문제/

/** The code looks at it. What it did not find, or could not look at, nobody else knows. */
export function wrongSetup(text: string, { report }: Given): boolean {
  const { state } = report.pay.setup
  return sentencesOf(text).some((sentence) => {
    if (!SETUP.test(sentence) || UNKNOWN.test(sentence)) return false
    if (SET_RIGHT.test(sentence)) return state !== 'ok'
    return SET_WRONG.test(sentence) && state !== 'fault'
  })
}
