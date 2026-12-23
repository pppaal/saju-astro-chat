/**
 * 질문 속 해·나이·나이대 → 그해 달마다(YEAR DETAIL)를 붙일 해, 질문 속 달 → 그 달의 날마다(MONTH DAYS)를
 * 붙일 달(순수·결정론, 시계 없음).
 *
 * 상담 데이터의 ## MONTHS AHEAD 는 오늘부터 12개월만 달마다 한 줄씩 싣는다. 질문이 그 밖의 해를
 * 짚으면('2031', 'at 45', 'in my 40s', '40대', '45살', '2031년') 그해의 달 12줄을 이번 턴 데이터에
 * 붙인다. 여기서는 글에서 해 후보만 뽑는다 — 12개월 창에 이미 든 해를 거르는 건 호출자
 * (yearCoveredByMonthsAhead)가 한다. '언제 결혼해요?'처럼 해를 짚지 않는 질문은 아무것도 내지 않는다
 * (평생 지도의 해마다 표가 답한다).
 *
 * 나이는 만 나이 — 그 나이가 되는 해 = 출생 연도 + 나이. 나이대는 그 10년의 해들(지금 그 나이대면
 * 올해부터), early/mid/late · 초반/중반/후반은 그 셋째 몫.
 *
 * 이어 묻는 말('6월은요?', 'Which days are best?')은 앞 대화가 짚은 때로 읽는다 — timeTexts 가 고른 글
 * (이번 질문과 앞선 질문 넷)을 오래된 것부터 읽어, 새로 말한 때가 앞의 때를 밀어낸다.
 */

/**
 * 한 질문에서 뽑은 후보 해(글에 나온 순서, 중복 없음). lastYear 는 앞 대화가 짚은 한 해 — '그다음 해'를
 * 여기서 센다.
 */
export function mentionedYears(
  text: string,
  birthYear: number,
  currentYear: number,
  lastYear?: number
): number[] {
  if (!text || !Number.isFinite(birthYear)) return []
  const hits: Array<{ at: number; years: number[] }> = []
  const inLife = (y: number) => y >= birthYear && y <= birthYear + 100
  const ageYear = (age: number) => (age >= 0 && age <= 100 ? birthYear + age : NaN)

  // 1) 네 자리 해 — 1900~2199, 앞뒤에 숫자가 없을 때만('2031', '2031년', "in '31" 은 안 봄).
  //    돈·수량('$2000', '2000 dollars', '2000원', '2000명')은 해가 아니다.
  for (const m of text.matchAll(
    /(?<![\d$€£₩.,])((?:19|20|21)\d{2})(?![\d,.]\d|\d|\s*(?:%|원|만|명|개|won|dollars?|bucks|usd|krw|people|words|calories|km|miles?)(?![a-z]))/gi
  )) {
    const y = Number(m[1])
    if (inLife(y)) hits.push({ at: m.index ?? 0, years: [y] })
  }

  // 2) 나이 — 'at 45', 'age 45', 'aged 45', 'turn(ing) 45', "when I'm 45", '45 years old'.
  //    시각('at 5 pm', 'at 5:30')은 나이가 아니다. 맨 'at N' 은 N 이 13 이상일 때만 나이로 본다 —
  //    'meeting at 3' 처럼 시각을 단위 없이 쓴 말이 세 살 해의 달 표를 끌어오지 않게.
  const notClock = (rest: string) => !/^\s*(?:[ap]\.?m\b|o'?clock|:\d)/i.test(rest)
  const ageRes: Array<{ re: RegExp; min: number }> = [
    { re: /\bat\s+(\d{1,3})\b/gi, min: 13 },
    { re: /\b(?:age|aged|turn|turns|turning)\s+(\d{1,3})\b/gi, min: 0 },
    { re: /\bwhen\s+i(?:'m|’m|\s+am|\s+was|\s+turn)\s+(\d{1,3})\b/gi, min: 0 },
    { re: /\b(\d{1,3})\s*(?:years?\s+old|yrs?\s+old|y\/o)\b/gi, min: 0 },
  ]
  for (const { re, min } of ageRes)
    for (const m of text.matchAll(re)) {
      const after = text.slice((m.index ?? 0) + m[0].length)
      if (!notClock(after) || Number(m[1]) < min) continue
      const y = ageYear(Number(m[1]))
      if (inLife(y)) hits.push({ at: m.index ?? 0, years: [y] })
    }
  // KO 나이 — '45살', '45세', '만 45세'(세기·세대는 아님).
  for (const m of text.matchAll(/(?<!\d)(\d{1,3})\s*(?:살|세)(?![기대])/g)) {
    const y = ageYear(Number(m[1]))
    if (inLife(y)) hits.push({ at: m.index ?? 0, years: [y] })
  }

  // 3) 나이대 — 'my 40s', "my 40's", 'my forties', 'my late 30s' / '40대', '사십대', '40대 후반'.
  const decadeYears = (decade: number, part?: string): number[] => {
    let lo = decade
    let hi = decade + 9
    const p = (part ?? '').toLowerCase()
    if (p === 'early' || p === '초반') hi = decade + 3
    else if (p === 'mid' || p === '중반') {
      lo = decade + 3
      hi = decade + 6
    } else if (p === 'late' || p === '후반') lo = decade + 6
    const all: number[] = []
    for (let a = lo; a <= hi; a++) {
      const y = ageYear(a)
      if (inLife(y)) all.push(y)
    }
    // 지금 그 나이대(또는 앞으로)면 올해부터, 통째로 지났으면 처음부터.
    const fromNow = all.filter((y) => y >= currentYear)
    return fromNow.length ? fromNow : all
  }
  const WORD_DECADE: Record<string, number> = {
    twenties: 20,
    thirties: 30,
    forties: 40,
    fifties: 50,
    sixties: 60,
    seventies: 70,
    eighties: 80,
    nineties: 90,
  }
  for (const m of text.matchAll(
    /\bmy\s+(?:(early|mid|late)[\s-]+)?(?:([1-9]0)['’]?s\b|(twenties|thirties|forties|fifties|sixties|seventies|eighties|nineties)\b)/gi
  )) {
    const decade = m[2] ? Number(m[2]) : WORD_DECADE[(m[3] ?? '').toLowerCase()]
    if (decade) hits.push({ at: m.index ?? 0, years: decadeYears(decade, m[1]) })
  }
  const KO_TENS: Record<string, number> = {
    이십: 20,
    삼십: 30,
    사십: 40,
    오십: 50,
    육십: 60,
    칠십: 70,
    팔십: 80,
    구십: 90,
  }
  for (const m of text.matchAll(
    /(?<!\d)([1-9]0|이십|삼십|사십|오십|육십|칠십|팔십|구십)\s*대(?:\s*(초반|중반|후반))?/g
  )) {
    const decade = /\d/.test(m[1]) ? Number(m[1]) : KO_TENS[m[1]]
    if (decade) hits.push({ at: m.index ?? 0, years: decadeYears(decade, m[2]) })
  }

  // 4) 오늘에서 센 해 — 'next year'·'내년'·'작년'. '올해'는 빼둔다(지금 달부터의 달 줄이 이미 있다).
  for (const r of relativeYears(text))
    if (r.offset !== 0 && inLife(currentYear + r.offset))
      hits.push({ at: r.at, years: [currentYear + r.offset] })
  if (lastYear !== undefined)
    for (const [re, n] of YEARS_FROM_LAST)
      for (const m of text.matchAll(re))
        if (inLife(lastYear + n)) hits.push({ at: m.index ?? 0, years: [lastYear + n] })

  hits.sort((a, b) => a.at - b.at)
  const seen = new Set<number>()
  const out: number[] = []
  for (const h of hits)
    for (const y of h.years)
      if (!seen.has(y)) {
        seen.add(y)
        out.push(y)
      }
  return out
}

/** 앞 대화가 짚은 해에서 센 해 — '그다음 해', 'the year after'. */
const YEARS_FROM_LAST: ReadonlyArray<readonly [RegExp, number]> = [
  [
    /그\s*다음\s*해|이듬해|\bthe\s+(?:following\s+year\b|year\s+after(?=\s*(?:that\b|[?.!,]|$)))/gi,
    1,
  ],
  [
    /그\s*(?:전|앞)\s*해|\bthe\s+(?:previous\s+year\b|year\s+before(?=\s*(?:that\b|[?.!,]|$)))/gi,
    -1,
  ],
]

// ─── 이어 묻는 말 ───────────────────────────────────────────────────────────────────────

/** 앞선 질문을 몇 개까지 거슬러 읽나 — '2031년 5월은요?' 뒤의 '6월은요?' · '7월은요?'도 2031년이다. */
const EARLIER_QUESTIONS = 4

/** 때를 묻고 끝난 앞 질문('언제 결혼해요?')과 그 답 — 대화는 답이 첫머리에서 말한 때로 이어진다. */
export interface AnsweredQuestion {
  text: string
  answer: string
}

/** 때를 찾아 읽을 글 — 이번 질문이 먼저, 그다음 앞선 질문들(최근 것부터). */
export type TimeText = string | AnsweredQuestion

/** 때를 묻는 말 — 'When will …', 'which month', '언제', '몇 월'. '언제나'·'몇 년째'는 아니다. */
const ASKS_WHEN =
  /\bwhen(?:['’]s|\s+(?:will|would|should|shall|can|could|might|may|is|are|am|do|does|did|was|were|exactly|else|then))\b|\bwhen\s*\?|\bhow\s+soon\b|\b(?:which|what)\s+(?:year|month|age|season)s?\b|\b(?:best|good|right|ideal|better|strongest|luckiest)\s+(?:year|month|time|season|moment)s?\b|언제(?!나|든)|몇\s*(?:월|살|년(?!\s*(?:째|동안|간|전|뒤|후|씩|이나)))|(?:어느|무슨)\s*(?:해|달|때|시기|계절)|(?:좋은|맞는|적당한|알맞은)\s*(?:해|달|때|시기|시점)/i

/**
 * 이번 질문과 앞선 질문들(최근 것부터 넷). 앞 질문이 때를 묻고 끝났거나 여러 해를 견줬으면 그 답도 함께
 * 넘긴다 — '언제 결혼해요?' 뒤의 '그럼 몇 월이 좋아요?'는 답이 말한 해를 묻는 말이다.
 */
export function timeTexts(
  question: string,
  earlier: ReadonlyArray<{ role: string; content?: string | null }>
): TimeText[] {
  const asked: TimeText[] = []
  let answer = ''
  for (const turn of [...earlier].reverse()) {
    if (asked.length === EARLIER_QUESTIONS) break
    const text = turn.content ?? ''
    if (turn.role === 'assistant') answer = text
    if (turn.role !== 'user') continue
    const open =
      ASKS_WHEN.test(text) || new Set(singleYears(text).map((y) => y.year ?? y.offset)).size > 1
    asked.push(open && answer ? { text, answer } : text)
    answer = ''
  }
  return [question, ...asked]
}

const askedOf = (t: TimeText): AnsweredQuestion =>
  typeof t === 'string' ? { text: t, answer: '' } : t

/** 답의 첫머리 두 문단 — 시스템 프롬프트가 물은 것부터 답하게 하므로 때는 여기 있다. */
const answerHead = (answer: string): string[] =>
  answer
    .trim()
    .split(/\n\s*\n/)
    .slice(0, 2)
    .map((p) => p.slice(0, 600))

/**
 * 답이 먼저 말한 해 — 지나온 해('2024년부터 버텨 왔고')보다 앞으로의 해가 먼저고, 지난 해는 열다섯 해 안만
 * 받는다(태어난 해를 집지 않게).
 */
function answerYear(answer: string, currentYear: number): number | undefined {
  for (const p of answerHead(answer)) {
    const years = singleYears(p)
      .filter((y) => y.offset !== 0)
      .sort((a, b) => a.at - b.at)
      .map((y) => y.year ?? currentYear + (y.offset ?? 0))
    const year = years.find((y) => y >= currentYear) ?? years.find((y) => y > currentYear - 15)
    if (year !== undefined) return year
  }
  return undefined
}

/**
 * 그해 달마다를 붙일 해 — 이번 질문이 짚은 해가 있으면 그것, 없으면 앞선 질문 가운데 가장 최근에 짚은
 * 해('그럼 그해 여름은?' 같은 이어 묻기). 해를 짚지 않고 때를 물은 앞 질문은 그 답이 말한 해로 읽는다.
 * 12개월 창에 이미 든 해(isCovered)는 건너뛰고, 많아야 max 개 — 나이대('my 40s')는 그 나이대의 첫 두 해
 * (지금 그 나이대면 올해부터)가 된다.
 */
export function pickDetailYears(
  texts: readonly TimeText[],
  opts: {
    birthYear: number
    currentYear: number
    isCovered: (year: number) => boolean
    max?: number
  }
): number[] {
  let years: number[] = []
  for (const { text, answer } of texts.map(askedOf).reverse()) {
    const last = years.length === 1 ? years[0] : undefined
    const named = mentionedYears(text, opts.birthYear, opts.currentYear, last)
    // 해를 새로 짚었으면(창 안의 해나 '올해'뿐이어도) 앞의 해를 끌어오지 않는다.
    if (named.length || relativeYears(text).length) years = named
    else if (answer) {
      const said = answerYear(answer, opts.currentYear)
      if (said !== undefined) years = [said]
    }
  }
  return years.filter((y) => !opts.isCovered(y)).slice(0, opts.max ?? 2)
}

// ─── 질문 속 달 ─────────────────────────────────────────────────────────────────────────

/** 질문이 짚은 달 — month 는 1~12. */
export interface NamedMonth {
  year: number
  month: number
}

const EN_MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const EN_MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'
const YEAR4 = '(?:19|20|21)\\d{2}'
const DAY_NO = '\\d{1,2}(?:st|nd|rd|th)?'
/** 달 이름으로만 쓰는 온전한 낱말 — 앞뒤 말이 없어도 달이다. */
const EN_SURE = /^(?:january|february|july|september|october|november|december)$/i
/** 이 말 뒤의 달 이름은 늘 달이다('in march', 'next may'). */
const EN_CUE =
  /(?:^|[^a-z])(?:in|by|until|till|during|early|late|mid|since|of|next|last|before|after)[\s-]+$/i
/** 이 말 뒤에서는 첫 글자가 대문자일 때만('this May', 'How is June'). */
const EN_WEAK_CUE =
  /(?:^|[^a-z])(?:this|is|was|will|how['’]?s|what['’]?s|about|around|for|from|to|through|on|or|and|vs\.?|versus|between|whole|entire)[\s-]+$|[,/&–-]\s*$/i
/** 달 이름 바로 뒤의 해 — 'March 2027', 'March of 2027', 'March 15th, 2027'. */
const EN_YEAR_AFTER = new RegExp(
  `^,?\\s*(?:of\\s+)?(?:(?:the\\s+)?${DAY_NO}\\s*,?\\s+(?:of\\s+)?)?(${YEAR4})(?![\\d,.]\\d|\\d)`,
  'i'
)
/** 달 이름 바로 뒤의 날 — 'March 5'(시각·개수는 아님). */
const EN_DAY_AFTER = new RegExp(
  `^\\s+(?:the\\s+)?${DAY_NO}(?![\\d:]|\\s*(?:[ap]\\.?m\\b|%|(?:years?|months?|weeks?|days?|hours?|minutes?|times?|people|kids|miles?|km)\\b))`,
  'i'
)
const EN_DAY_BEFORE = new RegExp(`(?<![\\d:])${DAY_NO}\\s+(?:of\\s+)?$`, 'i')
const EN_MONTH_NEXT = new RegExp(
  `^\\s*(?:or|and|to|through|until|vs\\.?|[-–/,&])\\s*(?:${EN_MONTH})\\b`,
  'i'
)
/** 태어난 날을 말하는 자리 — 그 달은 묻는 달이 아니다. */
const BIRTH_BEFORE =
  /\b(?:born|birthday|b-?day|birth\s*date|dob)\b[^.?!]{0,20}$|(?:생일|생년월일|출생)[^.?!]{0,12}$/i
const BIRTH_AFTER = /^\s*(?:\d{1,2}\s*일\s*)?(?:생|출생|에?\s*태어)/

/**
 * 숫자 날짜 — 미국식으로 달이 먼저다: '3/15', '3/15/27', '3/15/2027'. 주소·금액의 일부가 아닐 때만.
 * 날이 13 이상이면 날짜고, 12 이하면 분수나 점수('1/2 of', '7/10')로도 읽히니 날짜 자리일 때만 받는다.
 */
const SLASH_DATE = new RegExp(
  `(?<![\\d./$€£₩])(0?[1-9]|1[0-2])\\/(0?[1-9]|[12]\\d|3[01])(?:\\/(${YEAR4}|\\d{2}))?(?![\\d/]|\\.\\d)`,
  'g'
)
/** 날이 몇이든 치수나 몫 — '3/16 inch', '1/3 of my salary'('3/5 of next year' 는 날짜다). */
const SIZE_AFTER =
  /^\s*(?:%|(?:an?\s+)?(?:cups?|inch(?:es)?|miles?|pounds?|lbs?)\b|of\b(?!\s+(?:next|this|last)\s+year|\s+(?:19|20|21)\d{2}))/i
/** 날이 12 이하일 때만 분수·점수 — '1/2 the price', '3/4 done', '2/3 정도'. */
const SHARE_AFTER =
  /^\s*(?:"|″|(?:done|full|empty|way|off|odds|stars?|points?|hours?)\b|an?\s+(?:hour|day|week|month|year)\b(?!\s+to\b)|the\s+(?:price|cost|size|time|work|money|pay|rent|way|amount)\b|정도|만큼|이상|이하|씩|의)/i
/** 날짜 자리 — 앞이 문장 처음·'on'·'until'·요일·다른 날짜거나, 뒤가 '?'·시각·다른 날짜·'에/은/까지'. */
const DATE_SPOT_BEFORE =
  /(?:^|[.?!:;(\n])\s*$|(?:^|[^a-z])(?:on|by|until|till|since|before|after|from|to|through|between|is|was|about|around|for|this|next|last|and|or|vs\.?|versus|(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?|dates?|days?)[\s,]+(?:the\s+)?$|[-–~,&]\s*$/i
const DATE_SPOT_AFTER =
  /^\s*(?:\?|(?:at|or|to|through|until)\s+\d|of\s+(?:next|this|last|\d{4})\b|[-–~]\s*\d|(?:에|까지|부터|은|는|날|일)(?![가-힣])|(?:에|까지|부터|은|는|이후|이전|어때|괜찮))/i

interface MonthHit {
  at: number
  end: number
  month: number
  /** 달 바로 옆에 적힌 해. */
  year?: number
  /** 'last March' — 가장 최근의 그 달, 'this March' — 올해의 그 달. */
  cue?: 'last' | 'this'
  /** 오늘에서 센 달('다음 달') — 대화가 그 해에 머문다는 뜻은 아니다. */
  fromToday?: boolean
}

const shiftMonth = (year: number, month: number, n: number): NamedMonth => {
  const k = year * 12 + (month - 1) + n
  return { year: Math.floor(k / 12), month: (((k % 12) + 12) % 12) + 1 }
}

/** '27' → 2027. 해마다 표가 앞으로 30년이라, 그보다 먼 해로 읽히면 지난 세기의 해다('92' → 1992). */
const fullYear = (digits: string, thisYear: number): number => {
  const n = Number(digits)
  if (digits.length === 4) return n
  return 2000 + n > thisYear + 30 ? 1900 + n : 2000 + n
}

/** 글에 나온 달 — 해가 붙지 않은 달은 year 없이. last 는 앞 대화가 마지막으로 짚은 달. */
function monthHits(text: string, today: NamedMonth, last?: NamedMonth): MonthHit[] {
  const hits: MonthHit[] = []
  // 달로 읽을지는 바로 앞 낱말들로 갈린다 — 긴 글을 달마다 처음부터 훑지 않는다.
  const beforeOf = (at: number) => text.slice(Math.max(0, at - 60), at)
  const add = (m: RegExpMatchArray, hit: Omit<MonthHit, 'at' | 'end'>) => {
    const at = m.index ?? 0
    const end = at + m[0].length
    if (hit.month < 1 || hit.month > 12) return
    if (BIRTH_BEFORE.test(beforeOf(at)) || BIRTH_AFTER.test(text.slice(end))) return
    hits.push({ at, end, ...hit })
  }

  // 1) 영어 달 이름. 'may'·'march' 는 흔한 동사, 'June'·'April'·'Jan' 은 사람 이름이기도 해서 달로
  //    읽히는 자리(해·날짜가 붙거나 앞에 'in·next·until …')에서만 받는다.
  for (const m of text.matchAll(new RegExp(`(?<![a-z])(${EN_MONTH})\\.?(?![a-z])`, 'gi'))) {
    const at = m.index ?? 0
    const before = beforeOf(at)
    const after = text.slice(at + m[0].length)
    const year =
      EN_YEAR_AFTER.exec(after)?.[1] ?? new RegExp(`(?<!\\d)(${YEAR4})\\s+$`).exec(before)?.[1]
    const capital = /^[A-Z]/.test(m[1])
    const isMonth =
      !!year ||
      EN_SURE.test(m[1]) ||
      EN_DAY_AFTER.test(after) ||
      EN_DAY_BEFORE.test(before) ||
      EN_CUE.test(before) ||
      (capital && (EN_WEAK_CUE.test(before) || EN_MONTH_NEXT.test(after)))
    if (!isMonth) continue
    const cue = /\b(last|this)\s+$/i.exec(before)?.[1].toLowerCase()
    add(m, {
      month: EN_MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1,
      ...(year ? { year: Number(year) } : {}),
      ...(cue === 'last' || cue === 'this' ? { cue } : {}),
    })
  }

  // 2) 한국어 '5월'('3, 4월'의 3 도) — '월급'·'월세'는 아니다. '6개월'은 '개'가 끼어 걸리지 않는다.
  for (const m of text.matchAll(
    /(?<!\d)(\d{1,2})\s*(?:월(?!\s*(?:급|세|생|령))|(?=[,·]\s*\d{1,2}\s*월))/g
  )) {
    const y = new RegExp(`(${YEAR4})\\s*년(?:도)?\\s*$`).exec(beforeOf(m.index ?? 0))
    add(m, { month: Number(m[1]), ...(y ? { year: Number(y[1]) } : {}) })
  }

  // 3) 숫자 날짜 — '2027-03', '2027.3.15', '2027/03/15', '3/2027', 그리고 달이 먼저인 '3/15'(SLASH_DATE).
  for (const m of text.matchAll(
    new RegExp(
      `(?<![\\d./-])(${YEAR4})\\s?[-./]\\s?(0?[1-9]|1[0-2])(?!\\d)(?:\\s?[-./]\\s?\\d{1,2}(?!\\d))?`,
      'g'
    )
  ))
    add(m, { year: Number(m[1]), month: Number(m[2]) })
  for (const m of text.matchAll(
    new RegExp(`(?<![\\d./-])(0?[1-9]|1[0-2])\\/(${YEAR4})(?!\\d)`, 'g')
  ))
    add(m, { year: Number(m[2]), month: Number(m[1]) })
  for (const m of text.matchAll(SLASH_DATE)) {
    const at = m.index ?? 0
    const [month, day] = [Number(m[1]), Number(m[2])]
    const after = text.slice(at + m[0].length)
    const isDate =
      !!m[3] ||
      (!SIZE_AFTER.test(after) &&
        (day > 12 ||
          (!SHARE_AFTER.test(after) &&
            (DATE_SPOT_BEFORE.test(beforeOf(at)) || DATE_SPOT_AFTER.test(after)))))
    // 2월 30일 같은 날은 없다(2월 29일은 해를 모르니 받는다).
    if (!isDate || day > new Date(Date.UTC(2000, month, 0)).getUTCDate()) continue
    add(m, { month, ...(m[3] ? { year: fullYear(m[3], today.year) } : {}) })
  }

  // 4) 오늘에서 센 달 — 'next month', '다음 달', '이번 달', '지난달'.
  const relative: Array<[RegExp, number]> = [
    [/\bnext\s+month\b/gi, 1],
    [/\bthis\s+month\b/gi, 0],
    [/\blast\s+month\b/gi, -1],
    [/다다음\s*달/g, 2],
    [last ? /(?<!다|그\s*)다음\s*달/g : /(?<!다)다음\s*달/g, 1],
    [/이번\s*달/g, 0],
    [/(?:지난|저번)\s*달/g, -1],
  ]
  for (const [re, n] of relative)
    for (const m of text.matchAll(re))
      add(m, { ...shiftMonth(today.year, today.month, n), fromToday: true })

  // 5) 앞에서 짚은 달에서 센 달 — '그다음 달은요?', 'And the month after?'.
  if (last)
    for (const [re, n] of MONTHS_FROM_LAST)
      for (const m of text.matchAll(re)) add(m, shiftMonth(last.year, last.month, n))
  return hits.sort((a, b) => a.at - b.at)
}

const MONTHS_FROM_LAST: ReadonlyArray<readonly [RegExp, number]> = [
  [/그\s*다음\s*달|\bthe\s+(?:following\s+month\b|month\s+after(?=\s*(?:that\b|[?.!,]|$)))/gi, 1],
  [
    /그\s*(?:전|앞)\s*달|\bthe\s+(?:previous\s+month\b|month\s+before(?=\s*(?:that\b|[?.!,]|$)))/gi,
    -1,
  ],
]

const RELATIVE_YEARS: ReadonlyArray<readonly [RegExp, number]> = [
  // 'the next year'·'the last year' 는 앞으로·지난 열두 달이지 달력의 한 해가 아니다.
  [/(?<!\bthe\s)\bnext\s+year\b/gi, 1],
  [/\bthis\s+year\b/gi, 0],
  [/(?<!\bthe\s)\blast\s+year\b/gi, -1],
  [/내후년|(?<!내)후년/g, 2],
  [/내년/g, 1],
  [/올해/g, 0],
  [/재작년/g, -2],
  [/(?<!재)작년|지난해/g, -1],
]

/** 오늘에서 센 해 — 자리와 올해와의 차이. */
const relativeYears = (text: string): Array<{ at: number; offset: number }> =>
  RELATIVE_YEARS.flatMap(([re, offset]) =>
    [...text.matchAll(re)].map((m) => ({ at: m.index ?? 0, offset }))
  )

/** 글이 짚은 한 해들과 그 자리 — 네 자리 해와 'next year'·'내년'(나이·나이대는 한 해가 아니다). */
const singleYears = (text: string): Array<{ at: number; year?: number; offset?: number }> => [
  ...[...text.matchAll(new RegExp(`(?<![\\d$€£₩.,])(${YEAR4})(?!\\d)`, 'g'))].map((m) => ({
    at: m.index ?? 0,
    year: Number(m[1]),
  })),
  ...relativeYears(text),
]

/** 두 달이 구간('March to June', '3월부터 6월까지')으로 이어졌나 — 그 사이 달들까지 묻는 말이다. */
const RANGE_JOIN =
  /^\s*(?:to|through|thru|until|till|[-–~]|부터|에서)\s*(?:early|mid|late)?[\s-]*$/i
const KO_RANGE = /(?<!\d)\d{1,2}\s*[~–-]\s*\d{1,2}\s*월/

const sameMonth = (a: MonthHit, b: MonthHit): boolean =>
  a.month === b.month && (a.year ?? b.year) === (b.year ?? a.year)

interface MonthOptions {
  birthYear: number
  today: string
  /** 앞 대화가 짚은 한 해 — 해 없이 말한 달은 그 해의 달이다. */
  fallbackYear?: number
  /** 앞 대화가 마지막으로 짚은 달 — '그다음 달'을 여기서 세고, 12월 뒤의 '1월은요?'는 다음 해로 읽는다. */
  lastMonth?: NamedMonth
}

/** 해를 글이나 앞 대화에서 얻은 달인가(dated) — 아니면 오늘에서 센 달이다. */
type DatedMonth = NamedMonth & { dated: boolean }

/** 글이 짚은 달들. 구간은 달 줄이 답하므로 내지 않는다(ranges 면 낸다 — 답이 말한 '8월 초부터 9월 초'). */
function datedMonths(text: string, opts: MonthOptions, ranges = false): DatedMonth[] {
  if (!text) return []
  const [ty, tm, td] = opts.today.split('-').map(Number)
  const hits = monthHits(text, { year: ty, month: tm }, opts.lastMonth)
  // 두 날이 한 달 안이면('3/15-3/20') 그 달의 날 줄이 답이다 — 달과 달 사이만 구간이다.
  const isRange = hits.some(
    (h, i) =>
      i > 0 && !sameMonth(hits[i - 1], h) && RANGE_JOIN.test(text.slice(hits[i - 1].end, h.at))
  )
  if (!ranges && (isRange || KO_RANGE.test(text))) return []
  const oneMonth = hits.every((h) => sameMonth(hits[0], h))
  if (!ranges && !oneMonth && /\bbetween\b/i.test(text.slice(0, hits[0].at))) return []
  const lateDecember = tm === 12 && td >= 15
  const thisYearOf = (month: number) => (lateDecember && month !== 12 ? ty + 1 : ty)
  const years = singleYears(text)
  // 앞에서 짚은 달이 연말이면 두 달 안의 연초는 다음 해다('2031년 12월' 뒤의 '1월은요?').
  const { fallbackYear, lastMonth: last } = opts
  const followedYear = (month: number): number | undefined =>
    fallbackYear !== undefined && last?.year === fallbackYear && month + 12 - last.month <= 2
      ? fallbackYear + 1
      : fallbackYear
  const yearFor = (h: MonthHit): { year: number; dated: boolean } => {
    if (h.year !== undefined) return { year: h.year, dated: !h.fromToday }
    if (h.cue === 'last') return { year: h.month < tm ? ty : ty - 1, dated: true }
    if (h.cue === 'this') return { year: thisYearOf(h.month), dated: true }
    const near = [...years].sort((a, b) => Math.abs(a.at - h.at) - Math.abs(b.at - h.at))[0]
    if (near)
      return {
        year: near.year ?? (near.offset === 0 ? thisYearOf(h.month) : ty + near.offset!),
        dated: true,
      }
    const followed = followedYear(h.month)
    if (followed !== undefined) return { year: followed, dated: true }
    return { year: h.month >= tm ? ty : ty + 1, dated: false }
  }
  const out: DatedMonth[] = []
  for (const h of hits) {
    const { year, dated } = yearFor(h)
    if (year < opts.birthYear || year > opts.birthYear + 100) continue
    if (!out.some((x) => x.year === year && x.month === h.month))
      out.push({ year, month: h.month, dated })
  }
  return out
}

/**
 * 글이 짚은 달들(나온 순서, 중복 없음). 해가 붙지 않은 달은 — 같은 글에 해가 있으면 가장 가까운 그 해,
 * 없으면 이어 묻는 해(fallbackYear: 앞 대화가 짚은 한 해), 그것도 없으면 오늘부터 가장 먼저 오는 그 달
 * ('last March' 는 가장 최근의 그 달). 12월 하순의 '올해'는 다가오는 해다('# 오늘' 줄과 같은 규칙).
 * 구간으로 이어진 달은 달 줄이 답하므로 내지 않는다.
 */
export function mentionedMonths(text: string, opts: MonthOptions): NamedMonth[] {
  return datedMonths(text, opts).map(({ year, month }) => ({ year, month }))
}

/** 대화가 지금 짚고 있는 때 — 한 해(모르면 없음)와 달들. */
interface TimeFocus {
  year?: number
  months: NamedMonth[]
}

const focusOn = (months: DatedMonth[]): TimeFocus => ({
  year: months.every((m) => m.dated && m.year === months[0].year) ? months[0].year : undefined,
  months: months.map(({ year, month }) => ({ year, month })),
})

/** 앞선 질문들이 남긴 때 — 오래된 것부터 읽어, 새로 말한 때가 앞의 때를 밀어낸다. */
function focusOf(earlier: readonly TimeText[], opts: MonthOptions): TimeFocus {
  const thisYear = Number(opts.today.slice(0, 4))
  let focus: TimeFocus = { months: [] }
  for (const { text, answer } of earlier.map(askedOf).reverse()) {
    const named = datedMonths(text, {
      ...opts,
      fallbackYear: focus.year,
      lastMonth: focus.months.at(-1),
    })
    const years = mentionedYears(text, opts.birthYear, thisYear, focus.year)
    if (named.length) {
      focus = focusOn(named)
      continue
    }
    const year = years.length === 1 ? years[0] : answer ? answerYear(answer, thisYear) : undefined
    const said = answer
      ? answerHead(answer)
          .map((p) => datedMonths(p, { ...opts, fallbackYear: year ?? focus.year }, true))
          .find((months) => months.length)
      : undefined
    const months = (said ?? []).filter((m) => year === undefined || m.year === year)
    if (months.length) focus = focusOn(months)
    else if (year !== undefined) focus = { year, months: [] }
    else if (years.length || relativeYears(text).length) focus = { months: [] }
  }
  return focus
}

/** 달을 새로 짚지 않고 '며칠이 좋아요?'처럼 날을 이어 묻는 말. */
const ASKS_FOR_DAYS =
  /\b(?:which|what|best|worst|good|bad|lucky|exact|specific)\b[^.?!]{0,24}\b(?:days?|dates?)\b|며칠|몇\s*일|날짜|무슨\s*날|어느\s*날|좋은\s*날|나쁜\s*날|피할\s*날|길일|택일/i
/** 달 없이 말한 날 — 'the 15th', '23일은요?'. 차례('the 2nd house')와 기간('3일 뒤')은 아니다. */
const DAY_ALONE =
  /\bthe\s+([12]?\d|3[01])(?:st|nd|rd|th)\b(?!\s+(?:century|house|birthday|anniversary|grade|floor|street|avenue|time|child|kid|baby|son|daughter|marriage|wife|husband|date|job|person|place|year|month|week|day|one|card|sign|degree|half|quarter|round)\b)|(?<!\d)([12]?\d|3[01])\s*일(?=\s*(?:$|[?.!,~]|(?:은|는|에|이|날|쯤|까지|부터|엔|도|밤|낮|아침|저녁|오전|오후|어때|괜찮)))/i

/** 오늘부터 처음 오는 그 날짜의 달('the 15th' → 이번 달이나 다음 달). */
function nextMonthWithDay(day: number, today: string): NamedMonth {
  const [y, m, d] = today.split('-').map(Number)
  let n = day >= d ? 0 : 1
  while (day > new Date(Date.UTC(y, m + n, 0)).getUTCDate()) n++
  return shiftMonth(y, m, n)
}

/**
 * 그 달의 날마다를 붙일 달 — 이번 질문이 짚은 달. 달 없이 날을 물으면('그럼 며칠이 좋아요?', '23일은요?')
 * 앞 대화가 짚은 달(이번 질문이 해를 새로 짚었으면 끌어오지 않는다), 앞에서 짚은 때가 없으면 처음 오는
 * 그 날의 달. 많아야 max(2) 달 — 그보다 많이 짚으면 달끼리 견주는 질문이라 달 줄이 답한다.
 */
export function pickDetailMonths(
  texts: readonly TimeText[],
  opts: {
    birthYear: number
    today: string
    /** 이미 다른 줄이 그 달의 남은 날을 다 싣는가(## DAILY 14일). */
    isCovered?: (m: NamedMonth) => boolean
    max?: number
  }
): NamedMonth[] {
  const max = opts.max ?? 2
  const pick = (list: NamedMonth[]) =>
    list.length > max ? [] : list.filter((m) => !opts.isCovered?.(m))
  if (!texts.length) return []
  const { text } = askedOf(texts[0])
  const focus = focusOf(texts.slice(1), opts)
  const named = mentionedMonths(text, {
    ...opts,
    fallbackYear: focus.year,
    lastMonth: focus.months.at(-1),
  })
  if (named.length) return pick(named)
  if (singleYears(text).length) return []
  const alone = DAY_ALONE.exec(text)
  if (focus.months.length) return alone || ASKS_FOR_DAYS.test(text) ? pick(focus.months) : []
  const day = Number(alone?.[1] ?? alone?.[2] ?? 0)
  return day && focus.year === undefined ? pick([nextMonthWithDay(day, opts.today)]) : []
}
