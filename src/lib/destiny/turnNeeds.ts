/**
 * 이번 질문에 어떤 표가 필요한가(순수·결정론, 시계 없음).
 *
 * 하루하루의 표(## DAILY 14일 · 오늘의 행성 · 빠른 행성)와 행성만의 자세한 줄(식 · 회귀 · 진행 · 기간 주인)은
 * 대부분의 답이 쓰지 않는데 캐시 밖에서 턴마다 값을 치렀다. 그래서 질문이나 바로 앞 질문이 하루 단위의 때,
 * 행성을 말할 때만 싣는다. 놓치면 답이 날을 못 고르므로 그물은 넓게 — 헛걸리면 표 하나가 더 갈 뿐이다.
 * 고른 때, 다가올 7일, 달마다의 줄은 이 판단과 상관없이 늘 간다.
 */
import { ASKS_FOR_DAYS, DAY_ALONE, type TimeText } from './lifeYearQuery'

const EN_MONTH_WORD =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
/** 며칠 안에 하는 일 — '언제 말할까요?'는 날을 묻는 말이다. */
const EN_SOON_VERB =
  '(?:tell|ask|talk|text|call|email|message|send|sign|apply|submit|bring|say|meet|see|reply|respond|post|book|announce|propose|apologi[sz]e|hand\\s+in|give\\s+notice|have\\s+(?:the|that|this))'

const EN_DAYS = new RegExp(
  [
    // 오늘 · 내일 · 요일
    `\\b(?:today|tonight|tomorrow|tmrw|this\\s+(?:morning|afternoon|evening))\\b`,
    `\\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\\b`,
    // 주 — 'every week', '40 hours a week' 는 때가 아니다.
    `\\b(?:this|next|coming|following|upcoming|first|second|third|which|what|best|good|bad|in|within|the)\\s+(?:(?:a|one|two|three|four|five|six|\\d+|few|couple|couple\\s+of|week\\s+of|last|same|whole|entire)\\s+)*(?:weeks?|weekends?)\\b`,
    `\\bweekend\\b|\\bweek[\\s-]+by[\\s-]+week\\b`,
    // 날 — 'every day', 'these days', 'one day' 는 때가 아니다.
    `\\b(?:what|which|good|bad|best|worst|better|right|lucky|unlucky|exact|specific|certain|single|same|that|the|this|any|big|first|last|coming|next|few|some|other|more|\\d+|two|three|four|five|six|seven|eight|nine|ten|couple(?:\\s+of)?)\\s+days?\\b(?!\\s+(?:job|trip|care|shift|ago|one\\b))`,
    `\\bdays\\s+(?:ahead|to\\s+(?:avoid|pick|choose|watch))\\b|\\bday[\\s-]+(?:by|to)[\\s-]+day\\b|\\bdaily\\b|\\beach\\s+day\\b`,
    // 날짜 — 'December 29', '1/14', '2027-01-14'
    `\\b${EN_MONTH_WORD}\\.?\\s+(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)?\\b(?!\\d)`,
    `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${EN_MONTH_WORD}\\b`,
    `(?<![\\d/])(?:0?[1-9]|1[0-2])/(?:0?[1-9]|[12]\\d|3[01])(?![\\d%])|\\b\\d{4}-\\d{1,2}-\\d{1,2}\\b`,
    `\\b(?:what|which|good|best|exact|specific|the|a|any|wedding|closing|court|due|start(?:ing)?|move-?in|moving|surgery|launch|final|hearing)\\s+dates?\\b|\\bdates?\\s+(?:for|to|that|in)\\b|\\bdate\\s+night\\b`,
    `\\b(?:christmas|new\\s+year['’]?s\\s+(?:eve|day)|thanksgiving|valentine['’]?s)\\b`,
    // 곧 할 일의 때
    `\\bwhen\\s+(?:should|do|can|could|would|shall)\\s+(?:i|we)\\b[^.?!]{0,30}\\b${EN_SOON_VERB}\\b`,
    `\\btime\\s+to\\s+(?:finally\\s+|actually\\s+)?${EN_SOON_VERB}\\b|\\basap\\b|\\bright\\s+away\\b|\\bhow\\s+soon\\b`,
  ].join('|'),
  'i'
)

const KO_DAYS = new RegExp(
  [
    `오늘|내일|모레|글피|당장|[월화수목금토일]요일|요일`,
    `(?:이번|다음|다다음|담|돌아오는|오는|첫|둘째|셋째|마지막)\\s*주(?![가-힣]*(?:인공|제|문|식|택|년|기|소|장))|담주|금주|차주|주말(?!\\s*부부)|주중|평일`,
    `며칠|몇\\s*일|날짜|택일|길일|일진|손\\s*없는\\s*날|날마다|하루|이틀|사흘|나흘|닷새|열흘|보름`,
    `(?<![앞옛훗생])날(?:이|을|은|로|엔|에|도|들|\\s|\\?|,|$)`,
    `(?<!\\d)\\d{1,2}\\s*일(?!\\s*(?:전|째|간|차|동안|곱))|(?<![\\d/])\\d{1,2}/\\d{1,2}(?![\\d%])|\\d{4}-\\d{1,2}-\\d{1,2}`,
    `이번\\s*달|이달|월말|월초|연말|연초|크리스마스|설날|추석|연휴`,
    `언제[^.?!]{0,16}(?:말하|말을|말할|말해|얘기|이야기|연락|전화|문자|카톡|보내|꺼내|물어|계약|서명|접수|지원|제출|사과|고백|통보|만나자)`,
  ].join('|')
)

/** 행성만의 자세한 줄을 찾는 말. */
const EN_PLANETS =
  /\b(?:mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto|retrogrades?|transits?|eclipses?|solar\s+return|lunar|progress(?:ed|ions?)|profections?|zodiacal|ascendant|rising\s+sign|midheaven|sun\s+sign|moon|planets?|planetary|stars|astrolog\w*|horoscopes?|zodiac|natal|birth\s+chart|(?:my|our|his|her|the)\s+charts?)\b/i
const KO_PLANETS =
  /수성|금성|화성|목성|토성|천왕성|해왕성|명왕성|역행|일식|월식|행성|점성|별자리|트랜짓|트랜싯|보름달|초승달|그믐달|신월|만월|새\s*달\s*뜨|태양|(?:제|본명)\s*달(?:은|이|의)\s|어센던트|상승궁|상승점|중천|하우스|회귀|리턴|프로펙션|프로그레스|천궁도|차트/

/** 이번 질문과 바로 앞 질문 — 그보다 앞의 질문은 이미 지나간 이야기다. */
const recent = (texts: readonly TimeText[]): string[] =>
  texts.slice(0, 2).map((t) => (typeof t === 'string' ? t : t.text))

/** 하루 단위의 때를 묻거나 말하나 — 하루하루의 표를 싣는다. */
export function needsSingleDays(texts: readonly TimeText[]): boolean {
  return recent(texts).some(
    (t) => EN_DAYS.test(t) || KO_DAYS.test(t) || ASKS_FOR_DAYS.test(t) || DAY_ALONE.test(t)
  )
}

/** 행성이나 점성술 자체를 묻거나 말하나 — 행성만의 자세한 줄을 싣는다. */
export function asksAboutPlanets(texts: readonly TimeText[]): boolean {
  return recent(texts).some((t) => EN_PLANETS.test(t) || KO_PLANETS.test(t))
}

/** 일식과 월식, 그것이 일어나는 달의 모양을 묻나 — 사실지에 식의 줄을 덧붙인다. 토성이나 차트만 말한 것은 아니다. */
const ECLIPSES =
  /\beclipses?\b|\b(?:full|new)\s+moons?\b|\btransits?\b|일식|월식|보름달|신월|만월|새\s*달\s*뜨|트랜짓|트랜싯/i
export function asksAboutEclipses(texts: readonly TimeText[]): boolean {
  return recent(texts).some((t) => ECLIPSES.test(t))
}

/** 둘이 짝으로 보내는 날인가 — 결혼식, 고백, 데이트. 할 말이나 가족 일의 날을 짝의 글자로 고르지 않게. */
const LOVE_DAY =
  /\b(?:weddings?|marr(?:y|ied|iage)|elope|engage(?:d|ment)|propos(?:e|al|ing)|honeymoon|anniversar(?:y|ies)|romantic|date\s+night|getaway|weekend\s+away)\b|\b(?:our|first|second|third)\s+date\b|결혼|혼인|예식|식장|상견례|약혼|프[러로]포즈|청혼|고백|데이트|기념일|신혼|둘이\s*여행/i
export function asksOfLoveDay(texts: readonly TimeText[]): boolean {
  return recent(texts).some((t) => LOVE_DAY.test(t))
}
