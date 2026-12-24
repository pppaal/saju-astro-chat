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

// ─── 언제 '할지'를 묻나 ───────────────────────────────────────────────────────────────

const any = (parts: readonly string[], flags = '') => new RegExp(parts.join('|'), flags)
const sentences = (text: string): string[] => text.split(/(?<=[.!?…])\s+|\n+/)

/** 때를 묻는 낱말. */
const WHEN =
  /언제|며칠|무슨\s*요일|\bwhen\b|\bwhen(?=s\b)|\b(?:what|which)\s+day\b|\bhow\s+soon\b/gi
/** 곧 하는 일 — '먼저 만나자고 해 볼까요? 언제쯤이 좋아요?', 'what day do i tell them'. */
const SOON_ACT =
  /\b(?:tell|ask|talk|call|text|message|email|say|sign|send|reply|apply|submit|hand\s+in|bring\s+(?:it|this|that)\s+up|give\s+notice|meet)\b|만나자|말(?:하|할|해|을|씀)|얘기|이야기|연락|전화|보[내낼]|꺼[내낼]|고백|서명|접수|제출|통보|답(?:하|할|을|장)/i

/** 저절로 오는 일 — 'when do i stop missing him', 'when can i expect results'. */
const EN_COMES = `(?:(?:ever|finally|actually|start(?:\\s+to)?|get\\s+to)\\s+)?(?:${[
  'expect|hear|feel|heal|recover|relax|earn|win|fall|know|become|fit|match|last',
  'find\\s+(?:love|out|some(?:one|body)|a|my|the\\s+one)|meet\\s+(?:some(?:one|body)|any(?:one|body)|the\\s+(?:one|right)|a|new|my\\s+(?:person|soul\\s?mate|future|match))',
  'get\\s+(?:better|over|married|rich|pregnant|promoted|paid|hired|back\\s+to|(?:a|the)\\s+(?:job|raise|promotion|boyfriend|girlfriend))|go\\s+back\\s+to\\s+normal',
  'see\\s+(?:results?|progress|(?:any|a)\\s+change)|stop\\s+(?:missing|loving|crying|hurting|feeling|thinking|worrying|being)|make\\s+(?:money|it\\b)',
  'be\\s+(?:happy|ok(?:ay)?|fine|free|rich|better|done|over|together|able)|have\\s+(?:a\\s+(?:baby|kid|child|chance|future)|kids|children|enough|money)',
].join('|')})\\b`
const EN_GOOD = '(?:good|best|better|right|smart|safe|ideal|fine|ok(?:ay)?|too\\s+late)'
/** 'when' 뒤가 물음이고 하는 사람이 나나 우리일 때만 — 'when i was young', 'when will he text me'는 아니다. */
const EN_TO_ACT = any(
  [
    `\\b(?:when|how\\s+soon)\\s+(?:exactly\\s+)?(?:should|shall|do|can|could|would|must)\\s+(?:i|we)\\b(?!\\s+${EN_COMES})`,
    `\\bwhen\\s+should\\s+(?:(?:it|this|that)\\s+be\\b|(?!i\\b|we\\b|it\\b|this\\b|that\\b|things\\b)[a-z])`,
    `\\bwhen\\s+(?:to|(?:i|we)\\s+should|(?:am\\s+i|are\\s+we)\\s+supposed\\s+to)\\b(?!\\s+${EN_COMES})`,
    `\\bwhen(?:['’]?s|\\s+is|\\s+would|\\s+will)?\\s+(?:it\\s+)?(?:be\\s+)?(?:(?:a|the)\\s+)?${EN_GOOD}\\s+(?:time|day|moment|to|for)\\b(?!\\s+(?:to\\s+)?${EN_COMES})`,
    `\\bwhen(?:['’]?s|\\s+is|\\s+would)?\\s+(?:it\\s+)?(?:be\\s+)?${EN_GOOD}\\s*(?:[?,.!]|$)`,
    `\\bwhen\\s+(?:do|would)\\s+you\\s+(?:do|say|suggest|recommend|(?:think\\s+)?(?:i|we)\\s+should)\\b`,
    `(?<!\\bsince\\s+)\\b(?:when|how\\s+soon)(?:\\s+(?:exactly|then|tho(?:ugh)?|roughly|precisely|please))?\\s*(?:[?,.!:;…-]|$)`,
    `\\b(?:what|which)\\s+day\\b(?!\\s+(?:did|was|were|will|does|he|she|they|it|is\\s+(?:it|he|she|today|that)))`,
  ],
  'i'
)

/** 지난 일 — '언제 그랬어요', '언제였죠'. 받침이 ㅆ 인 글자는 '있'과 '겠'만 빼면 지난 일의 말끝이다. */
const SSANG = Array.from({ length: 399 }, (_, i) => String.fromCharCode(0xac14 + i * 28))
const KO_PAST = new RegExp(
  `^언제[^.?!요죠까]*[${SSANG.filter((c) => !'있겠'.includes(c)).join('')}](?!으면)`
)
const KO_THAT_WAS = /(?:게|건|것이|그날이?|생일이?|시험이?|면접이?)\s*언제/
/** 저절로 되는 일 — '괜찮아질까요', '취직돼요', '연락 와요'. '하면 될까요'와 '헤어질까요'는 아니다. */
const KO_COMES = any([
  '(?<!헤어)(?<=[아어해혀워려라])(?:지[는면고나]|질|집니|져)|풀[리려릴]|끝[나날남]|생[기겨길긴]|팔[리려릴]|나[와올오]|돈[^.?!]*모[이여일]|들어[와올오]|바[뀌뀔껴]|변[하할해]|트[이여일]|잡[히혀힐]|붙[어을]',
  '(?<![면도야]\\s*)(?:될까|돼요|되나|되죠|됩니)|(?:합격|취직|취업|승진|성공|임신)(?:할|해|하[나죠])|알\\s*(?:게|수)|언제쯤?\\s+나을',
  '돌아(?:와|올|오)|(?:^|\\s)(?:와요|올까|올지|오나|오죠|옵니)',
  '(?:좋은\\s*사람|인연|짝|배우자)[^.?!]*만[나날]|기다[리려릴]',
])
/** 하는 사람이 다른 사람 — 이름(opts.names)도 여기에 든다. '남편한테 언제'는 아니다. */
const KO_SOMEBODY =
  '그\\s*사람|그분|상대(?:방)?|걔|얘|쟤|애들?|아이|아들|딸|오빠|누나|언니|형|동생|남친|여친|남자\\s*친구|여자\\s*친구|썸[남녀]|전남친|전여친|남편|아내|와이프|신랑|엄마|아빠|어머니|아버지|부모님|친구|사장|팀장|상사|집주인'
/** 그 사람이 주는 것 — '언제 연락 줄까요'. */
const KO_GIVES =
  /(?:연락|답장?|전화|문자|톡)[을를]?\s*(?:해\s*)?(?:줄|주[나시는려]|줘|받)|(?:저|나|저희|우리)(?:한테|에게)|[제내]게\s/
/** '남편이 언제 말하는 게 좋을까요?', '부모님 언제 찾아뵐까요?'는 할 일의 때다. */
const KO_SHOULD =
  /는\s*게\s*(?:좋|나|맞)|[야면도]\s*(?:할|하|해|될|되|돼|좋|나|괜찮)|뵙|뵐|봬|모[시실]|초대|소개/
const KO_ASKS = /언제(?!나|든|까지|\s*한\s*번)|무슨\s*요일|며칠(?!\s*(?:전|째|간|동안|만|이나))/

const plainNames = (names: ReadonlyArray<string | null | undefined>): string[] =>
  names.flatMap((n) => {
    const own = (n ?? '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return own ? [own] : []
  })

/** 한 문장이 우리가 할 일의 때를 묻나. */
function sentenceToAct(s: string, names: readonly string[]): boolean {
  if (EN_TO_ACT.test(s)) return true
  const rest = s.slice(KO_ASKS.exec(s)?.index ?? s.length)
  if (!rest || KO_PAST.test(rest) || KO_THAT_WAS.test(s) || KO_COMES.test(rest)) return false
  const who = `(?:${[...names, KO_SOMEBODY].join('|')})(?:\\s*[님씨])?`
  const somebody = any([
    `${who}(?:(?:이|가|은|는|께서|이가|이는)\\s[^.?!]*|\\s+)언제`,
    `언제\\S*\\s+${who}(?:이|가|께서|이가)\\s`,
  ])
  return KO_SHOULD.test(rest) || !(KO_GIVES.test(rest) || somebody.test(s))
}
/** 언제 할지를 묻지 않는 문장에서는 때의 낱말을 뺀 글 — '언제 연락 와요?'가 날을 묻는 말로 읽히지 않게. */
export const withoutIdleWhen = (
  text: string,
  names: ReadonlyArray<string | null | undefined> = []
): string =>
  sentences(text)
    .map((s) => (sentenceToAct(s, plainNames(names)) ? s : s.replace(WHEN, ' ')))
    .join(' ')

/** 할지 말지 묻는 말 — '옮겨도 될까요?', 'should i take it'. '왜 혼자일까요?'와 '합격할까요?'는 아니다. */
const TO_DO_OR_NOT =
  /(?<![일이])까요|[가-힣]도\s*(?:돼|되|괜찮)|말아요|말까|할지|(?:해야|져야|가야|둬야)\s*(?:돼|되|하|합)|는\s*게\s*(?:나|좋|맞)|\bshould\b|\b(?:do|can|could|shall)\s+(?:i|we)\b|\bworth\s+(?:it|a|\w+ing)\b|\bgood\s+idea\b|\bor\s+not\b|\btime\s+to\b/i
const EN_WILL_IT = new RegExp(`\\b(?:do|can|could)\\s+(?:i|we)\\s+${EN_COMES}`, 'gi')
const asksToDoOrNot = (text: string): boolean =>
  sentences(text).some(
    (s) => TO_DO_OR_NOT.test(s.replace(EN_WILL_IT, ' ')) && (KO_SHOULD.test(s) || !KO_COMES.test(s))
  )
/** 몇 달, 몇 해 뒤의 일 — 고른 때의 줄이 답한다. */
const FAR_OFF = /결혼|연애|만나(?!자)|아이|임신|\bmarr|\blove\b|\bmeet\b|\bbaby\b|\bkids?\b/i
const SHORT = 40
/**
 * 곧 할 일을 언제 할지 묻나 — '언제 말해요?', 'when should i text him'. 무엇을인지 말하지 않고 때만 이어 묻는 짧은
 * 말('그럼 언제?', 'so when')은 앞에서 할지 말지 물은 그 일이다. 지난 일, 저절로 올 일, 남이 할 일의 때는 아니다:
 * 좋은 날의 줄이 그 사람의 연락을 내다본 말로 읽힌다.
 */
export function asksWhenToAct(
  said: string,
  before = '',
  names: ReadonlyArray<string | null | undefined> = []
): boolean {
  if (!withoutIdleWhen(said, names).match(WHEN)) return false
  return (
    SOON_ACT.test(said) ||
    (said.trim().length <= SHORT && !FAR_OFF.test(said) && asksToDoOrNot(before))
  )
}

// ─── 무엇을 하려는 날인가 ─────────────────────────────────────────────────────────────

/** 둘이 짝으로 보내는 날인가 — 결혼식, 고백, 데이트. 할 말이나 가족 일의 날을 짝의 글자로 고르지 않게. */
const LOVE_DAY =
  /\b(?:weddings?|marr(?:y|ied|iage)|elope|engage(?:d|ment)|propos(?:e|al|ing)|honeymoon|anniversar(?:y|ies)|romantic|date\s+night|getaway|weekend\s+away)\b|\b(?:our|first|second|third)\s+date\b|결혼|혼인|예식|식장|상견례|약혼|프[러로]포즈|청혼|고백|데이트|기념일|신혼|둘이\s*여행/i
/** 말 자체가 짝의 일인 것 — '결혼하자고 말할까요?'. */
const LOVE_TALK =
  /\b(?:propos(?:e|al|ing)|marry\s+me|ask\s+(?:him|her|them)\s+out)\b|결혼하자|프[러로]포즈|청혼|고백|데이트/i
const TALK =
  /\b(?:tell|say|talk|bring\s+(?:it|this|that)\s+up|ask|call|text)\b|말(?:하|할|해|씀)|얘기|이야기|알[리려릴]|연락|전화|통보/i
/** 짝이 아닌 사람에게 하는 말 — '프러포즈를 받았는데 부모님께 언제 말해요?'. */
const TO_OTHERS =
  /(?:부모님|엄마|아빠|어머[니님]|아버[지님]|가족|친구|회사|언니|누나|형|동생|아이|애)[가-힣]{0,3}(?:께|한테|에게)|\b(?:tell|ask|call|text|talk\s+to)\s+(?:my|his|her|our|the)\s+(?:mom|mother|dad|father|parents?|family|folks|boss|ex|kids?|sister|brother|friends?)\b/i
/** 가장 가까운 질문의 일이 먼저다 — '결혼하기로 했는데 부모님께 언제 말씀드려야 할까요?'는 할 말의 날이다. */
export function asksOfLoveDay(texts: readonly TimeText[]): boolean {
  for (const t of recent(texts)) {
    const talk = sentences(t).filter((s) => TALK.test(s) && (s.match(WHEN) || TO_DO_OR_NOT.test(s)))
    if (talk.some((s) => TO_OTHERS.test(s))) return false
    if (LOVE_TALK.test(t)) return true
    if (talk.length) return false
    if (LOVE_DAY.test(t)) return true
  }
  return false
}
