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
 * (이번 질문과 앞선 질문 넷)을 오래된 것부터 읽어, 새로 말한 때가 앞의 때를 밀어낸다. 묻기 전에 말해 둔
 * 지난 일('We met in October. Is he the one?')의 때는 묻는 때가 아니다(isTold).
 */
import { isFromToday } from '@/lib/destiny/countStart'

// ─── 낱말로 쓴 수 ───────────────────────────────────────────────────────────────────────

const EN_ONES = 'one two three four five six seven eight nine'.split(' ')
const EN_TEENS =
  'ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const EN_TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
/** '45', 'forty-five', 'three'. */
const EN_NUMBER = `\\d{1,3}|(?:${EN_TENS.join('|')})(?:[\\s-](?:${EN_ONES.join('|')}))?|${[...EN_TEENS, ...EN_ONES].join('|')}`

function enNumber(word: string): number {
  if (/\d/.test(word)) return Number(word)
  const [head, one = ''] = word.toLowerCase().split(/[\s-]+/)
  const tens = EN_TENS.indexOf(head)
  if (tens >= 0) return (tens + 2) * 10 + EN_ONES.indexOf(one) + 1
  return EN_ONES.indexOf(head) + 1 || EN_TEENS.indexOf(head) + 10
}

/** 햇수를 세는 말('삼 년 뒤')과 나이를 세는 말('마흔', '서른다섯'). */
const KO_NUMBER: Record<string, number> = {
  ...Object.fromEntries('일이삼사오육칠팔구십'.split('').map((w, i) => [w, i + 1])),
  ...{ 이십: 20, 삼십: 30, 사십: 40, 오십: 50, 육십: 60, 칠십: 70, 팔십: 80, 구십: 90 },
  ...{ 스무: 20, 스물: 20, 서른: 30, 마흔: 40, 쉰: 50, 예순: 60, 일흔: 70, 여든: 80, 아흔: 90 },
  ...{ 하나: 1, 한: 1, 둘: 2, 두: 2, 셋: 3, 세: 3, 넷: 4, 네: 4 },
  ...{ 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 },
}
const koNumber = (word: string): number =>
  KO_NUMBER[word] ?? (/^십./.test(word) ? 10 + KO_NUMBER[word.slice(1)] : Number(word))

/** 나이로 읽히는 자리의 순우리말 수 — '마흔에는', '서른다섯 살', '쉰 넘어서'('서른 명', '쉰 목소리'는 아니다). */
const KO_AGE_WORD =
  /(스무|스물|서른|마흔|쉰|예순|일흔|여든|아흔)\s?(하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|아홉)?(?=\s*(?:살|에|엔|은|는|이\s*(?:되|넘)|되|넘|쯤|즈음|무렵|부터|까지|전|이후))/g

/** '살' 없이 쓴 나이 — '45에 은퇴', '40 넘으면', '사십에 결혼'. 나이에 하는 일이 붙거나 넘고 되는 말일 때만. */
const KO_AGE_BARE =
  /(?<![\d.,/:가-힣])([3-9]\d|삼십|사십|오십|육십|칠십|팔십)(?=(?:에|엔)\s*(?:은퇴|퇴직|결혼|재혼|창업|임신|출산|애|아이|첫|이직|시작|독립|집)|\s*(?:넘으면|넘어서|넘기|되면|되기\s*전))/g

const EN_MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const EN_MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'

/** 태어난 해를 말하는 자리 — 'I was born in 1990', 'my bday is 9/12/1990', '1990년생이에요'. 묻는 해가 아니다. */
const BORN_BEFORE =
  /(?<!\bbe\s)\b(?:born|dob)\b[^.?!]{0,20}$|(?:\b(?:birthday|b-?day|birth\s*date)(?:\s+(?:is|was|:))?|생일(?:은|이)?|생년월일(?:은|이)?)\s*:?\s*[\d/.\s년월-]*$/i
const BORN_AFTER =
  /^\s*년?(?:\s*\d{1,2}\s*월)?(?:\s*\d{1,2}\s*일)?\s*(?:생(?![각활기일])|출생|에\s*태어났)/
const isBirthYear = (text: string, at: number, length: number): boolean =>
  BORN_BEFORE.test(text.slice(Math.max(0, at - 40), at)) || BORN_AFTER.test(text.slice(at + length))

/** 받침이 ㅆ인 글자('났·했·졌') — '있다'와 '겠'은 지난 일이 아니다. */
export const KO_PAST_SYLLABLE = Array.from({ length: 19 * 21 }, (_, i) =>
  String.fromCharCode(0xac00 + i * 28 + 20)
)
  .filter((c) => c !== '있' && c !== '겠')
  .join('')

/**
 * 지난 일을 묻는 말 — 'How was …', 'Why did …', '어땠어요', '왜 그렇게 힘들었어요'. 12월 하순의 '올해'와 해
 * 없이 말한 달은 앞날로 읽지만, 지난 일을 물으면 지나온 쪽이다. 'What did you say …' 는 상담사에게 묻는 말.
 */
export const ASKS_PAST = new RegExp(
  [
    `(?:^|,\\s*|\\b(?:how|why|what|when|where|who|and|but|so)\\s+)(?:was|were|did)\\b(?!\\s+your?\\b)`,
    `\\bwhy\\s+(?:has|have|had)\\b|\\b(?:happened|went\\s+wrong|what\\s+made)\\b`,
    `어땠|있었(?:나|을까|죠|지|던)|왜.{0,30}[${KO_PAST_SYLLABLE}]|[${KO_PAST_SYLLABLE}]던\\s*(?:이유|까닭)`,
  ].join('|'),
  'i'
)
/** 앞날을 묻는 말 — 'Will March be better?', '3월엔 나아질까요?'. */
const ASKS_AHEAD = /\bwill\b|\bgoing\s+to\b|\bgonna\b|나아질|좋아질|될까|할까|(?:좋|괜찮)을까/i

/**
 * at 자리의 말이 든 문장 — 'Why was this year so hard? Will March be better?' 의 3월은 앞날이다. 문장부호 없이
 * 길게 이어 쓴 글은 그 앞뒤만 본다: 때마다 글 전체를 다시 훑지 않게.
 */
const LONGEST_SENTENCE = 400
function sentenceAt(text: string, at: number): string {
  const start = Math.max(0, at - LONGEST_SENTENCE)
  const near = text.slice(start, at + LONGEST_SENTENCE)
  const here = at - start
  const from = Math.max(...['.', '?', '!', '\n'].map((c) => near.lastIndexOf(c, here))) + 1
  const rest = near.slice(here).search(/[.?!\n]/)
  return near.slice(from, rest < 0 ? undefined : here + rest).trim()
}
const asksPast = (text: string, at: number): boolean => ASKS_PAST.test(sentenceAt(text, at))

/**
 * 지난 일을 말하는 낱말 — 'met'·'broke up'·'got married', 그리고 'I'·'we' 바로 뒤의 '-ed'('he applied').
 * 정한 일('we picked March', 'I booked …')은 앞날이라 뺀다. 꼴이 현재와 같은 'quit'·'split' 은 따로 가린다.
 */
const PAST_VERB = new RegExp(
  [
    `\\b(?:met|dated|(?<!\\b(?:is|are|days|weeks|time)\\s)left|broke|ended|failed|separated|divorced|cheated|ghosted|blocked|dumped|proposed|moved|started|began|lost|found|went|came|had|felt|saw|became|turned|happened|died|passed|fell|changed|stopped|fought|argued|graduated|joined|opened|launched|signed|bought|sold|called|texted|was|were|quit|split)\\b`,
    `\\bgot\\s+(?:married|engaged|divorced|fired|laid|pregnant|sick|hired|promoted|together|back|dumped|worse|better)\\b`,
    `(?<=\\b(?:i|we|he|she|they|it)\\s)(?:said|told|gave|took|made|thought|knew|wrote|paid|grew|kept|held|built|won|hit|hurt)\\b`,
    `(?<=(?<!\\b(?:am|is|are)\\s)\\b(?:i|we|he|she|they|it)\\s)(?!(?:plan|book|schedul|reserv|arrang|pick|select|suggest|prefer|consider|decid|expect|hop|want|ask|wonder|notic|mark|check)\\w*)\\w{2,}(?<!e)ed\\b`,
  ].join('|'),
  'gi'
)
const PRESENT_TOO = /^(?:quit|split)$/i
const PRESENT_FORM = /\b(?:to|do|does|let|when|after|before|until|once)\b/i
/** 아직 오지 않은 일을 말하는 낱말 — 'if we moved in March', 'I want him back by March'('in May' 의 May 는 달이다). */
const NOT_YET =
  /\b(?:will|would|should|could|can(?!['’]?t)|might|shall|gonna|going|if|wish|unless|want(?:s|ed)?|hop(?:e|ed|ing)|plan(?:s|ned|ning)?|scheduled|supposed|booked)\b|(?<!\b(?:in|since|of|last|this|by|until|from|to)\s)\bmay\b/i
const NOT_YET_AFTER_VERB =
  /\b(?:is|are|starts?|begins?|ends?|opens?|comes?|leaves?|due|set|thinking|considering|moving|marrying|getting|leaving)\b/i

/** 이름씨를 꾸미는 말 — 'Should I marry the man I met …' 의 should 는 만난 일에 걸리지 않는다. */
const RELATIVE =
  /\b(?!(?:if|when|once|unless|until|till|after|before|and|or|but|so|because|since|while|that|whether|wish|hope|hoping|think|say|should|would|could|can|will|shall|may|might|do|does|did|am|is|are|was|were)\b)[a-z]+\s+(?:that\s+|who\s+|which\s+)?(?:i|we|he|she|they)\s+(?:(?:just|first|only)\s+)?$/i
/** 그 일에는 제 때가 따로 붙어 있다 — 'the shop I opened in 2024 do in 2027' 의 2027년은 연 때가 아니다. */
const HAS_ITS_TIME = new RegExp(
  `(?:\\b(?:19|20|21)\\d{2}|\\b(?:last|this)\\s+(?:year|month|week)|\\bago|[^a-z](?:${EN_MONTH}))\\s+(?!(?:and|or|in|on|of|at|to)\\b)[a-z]`,
  'i'
)
/** 때로 시작하는 문장의 앞머리 — 'In October we broke up.', 'October was hard.'. */
const OPENS_WITH_TIME =
  /^\s*(?:(?:and|but|so)\s+)?(?:(?:back\s+)?(?:in|on|around|during)\s+|last\s+)?(?:early\s+|late\s+|mid[\s-])?$/i

/** 달 뒤에서 지난 일을 말하는 말 — '10월에 만난 사람', '10월에 헤어졌는데', '3월부터 사귀고 있어요'. */
const KO_TOLD = new RegExp(
  `만난|사귄|헤어진|시작한|그만둔|떠난|(?:이혼|결혼|약혼|이별|고백|재회|이사|입사|퇴사|이직|창업|개업|졸업|수술)한(?![다대]|$)|옮긴|들어간|생긴|낳은|잃은|차인|[${KO_PAST_SYLLABLE}](?!으면)|^\\s*년?\\s*(?:부터.*(?:고\\s*있|는\\s*중)|이후로|이래)`
)
/** 지난 꼴이지만 앞날인 말 — '5월에 결혼하기로 했어요', '6월에 식장을 예약했어요'. */
const KO_NOT_TOLD = /기로|려고|예정|계획|예약|잡[았혔]|정[했해]|[자다라]고/

/**
 * 지난 일을 말하는 자리인가 — 'I met him in October. Is he the one?', 'single since March', '10월에 헤어졌는데'.
 * 앞날로 읽으면 만난 달이 다음 해 10월이 된다. over 는 이미 지난 때라는 뜻 — '작년부터'는 그때를 묻지 않는다.
 */
function tellsPast(text: string, at: number, end: number, over = false): boolean {
  const after = text.slice(end)
  if (over && /^\s*년?\s*부터/.test(after)) return true
  // '3년 전에 퇴직하고 …' — 햇수로 센 지난 때는 묻는 문장이 아니면 말해 둔 것이다.
  const counted = over && /년\s*전$/.test(text.slice(at, end)) && /^\s*에\s/.test(after)
  if (counted && text[end + after.search(/[.?!\n]|$/)] !== '?') return true
  const clause =
    text
      .slice(Math.max(0, at - 120), at)
      .split(/[,;.?!\n]/)
      .at(-1) ?? ''
  // 'Since March is busy, …' 는 까닭을 대는 말이다.
  if (/\bsince\s+(?:early\s+|late\s+|mid[\s-])?$/i.test(clause))
    return text[end - 1] === '.' || !/^\s+(?:is|will|looks?|seems?)\b/i.test(after)
  const verb = [...clause.matchAll(PAST_VERB)].at(-1)
  if (verb && !/\b(?:for|to|until|till|by|about)\s+$/i.test(clause)) {
    const from = verb.index ?? 0
    const before = clause.slice(0, from)
    const rest = clause.slice(from + verb[0].length)
    const present = PRESENT_TOO.test(verb[0]) && PRESENT_FORM.test(before)
    const real = (!present && !NOT_YET.test(before)) || RELATIVE.test(before)
    const elsewhere = [NOT_YET, NOT_YET_AFTER_VERB, HAS_ITS_TIME].some((re) => re.test(rest))
    if (real && !elsewhere) return true
  }
  if (OPENS_WITH_TIME.test(clause)) {
    const next = /^[^;.?!\n]{0,60}/.exec(after)?.[0] ?? ''
    const told = [...next.matchAll(PAST_VERB)][0]
    const before = next.slice(0, told?.index)
    if (told && !NOT_YET.test(before) && !NOT_YET_AFTER_VERB.test(before)) return true
  }
  const said = /^[^,.?!\n]{0,28}/.exec(after)?.[0] ?? ''
  return KO_TOLD.test(said.split(KO_NOT_TOLD)[0])
}

/** '왜'가 아니어도 그 일을 묻는 말 — '이유가 뭘까요?', '무슨 일이 있었던 걸까요?', '뭐가 문제였을까요?'. */
const KO_ASKS_ABOUT_IT = `이유|까닭|원인|의미|무슨\\s*일이?\\s*[있생났일벌]|(?:뭐|뭘|무엇|어떻게).{0,20}[${KO_PAST_SYLLABLE}]`
/** 같은 문장에서 그 일의 까닭이나 모습을 묻는 말 — 'Tell me why he left in October', '10월에 헤어진 이유가 뭘까요?'. */
const ASKS_ABOUT_IT = new RegExp(
  [
    `\\b(?:why|what|how|whether)\\s+(?:i|we|he|she|they|it|that|this|things?|everything|(?:my|our|his|her|the)\\s+\\w+)\\b`,
    `\\bwhat\\s+(?:changed|broke|ended|started|led|caused)\\b|\\bwhich\\b.{0,30}\\b(?:was|were|did)\\b|\\bwhy(?:\\s+so\\s+[a-z]+)?$`,
    KO_ASKS_ABOUT_IT,
  ].join('|'),
  'i'
)
/** 따로 선 문장으로 그 일을 묻는 말 — '… Why?', '… 이유가 뭘까요?', '… What was that year like?'. */
const ASKS_BACK = new RegExp(
  [
    `^(?:(?:but|and|so)\\s+)?why(?:\\s+(?:though|so|exactly))?$|^how\\s+come$|^왜\\s*(?:요|죠|일까요?)?$`,
    `\\bthat\\s+(?:year|month|time|spring|summer|fall|autumn|winter)\\b|\\bback\\s+then\\b`,
    `(?:그\\s*(?:해|달|때|시기|무렵)|당시)(?!\\s*(?:부터|이후))`,
    KO_ASKS_ABOUT_IT,
  ].join('|'),
  'i'
)
/** 제 때를 따로 말하는 문장 — '… Why was 2023 so hard?', '… 왜 아직도 못 잊을까요?'. */
const OWN_TIME =
  /\d|\b(?:last|this|next)\s+(?:year|month|week|time|spring|summer|fall|autumn|winter)\b|\b(?:now|today|yesterday|lately|recently|still|these\s+days)\b|\b(?:january|february|april|june|july|august|september|october|november|december)\b|\b(?:in|last|next)\s+(?:march|may)\b|작년|올해|내년|지난|이번|요즘|지금|아직|어제|오늘/i
/** 'Was it right?' 는 그때가 어땠는지가 아니라 그 일이 옳았는지를 묻는다. */
const YES_OR_NO = /^(?:was|were|did)\b/i

const asksBack = (asking: string): boolean => {
  const sentence = asking.trim().replace(/[\s.?!~]+$/, '')
  return ASKS_BACK.test(sentence) || (ASKS_PAST.test(sentence) && !YES_OR_NO.test(sentence))
}

/**
 * 묻기 전에 말해 둔 지난 일의 때인가 — 'We met in 2019. Is he the one?'. 표를 붙이면 상담사가 묻지도 않은
 * 그해의 달, 그달의 날을 고르므로 표도 붙이지 않고, 대화가 짚은 때도 옮기지 않는다. 그 일을 물으면('… Why?')
 * 묻는 때다.
 */
function isTold(text: string, at: number, end: number, over: boolean): boolean {
  if (!tellsPast(text, at, end, over)) return false
  const own = sentenceAt(text, at)
  if (ASKS_PAST.test(own) || ASKS_ABOUT_IT.test(own)) return false
  return !text
    .split(/[.?!\n]/)
    .map((s) => s.trim())
    .some((s) => s !== own && !OWN_TIME.test(s) && asksBack(s))
}

// ─── 해가 아닌 네 자리 ──────────────────────────────────────────────────────────────────

/** 이 말 뒤의 네 자리는 번호나 값이다 — '번호 2031', 'bus 2031', 'rent is 2000', '010-2031-5512', 'UA2031'. */
const NUMBER_BEFORE = new RegExp(
  [
    `(?:번호|비번|번지|코드|끝\\s*자리)(?:가|는|은|이|를)?\\s*:?\\s*$`,
    `(?<!\\b(?:look|looking|looked)\\s)\\bat\\s+$`,
    `(?<!\\d)\\d{2,3}[-–]\\s?$`,
    `\\b(?:number|numbers|no\\.|code|pin|zip|apartment|apt\\.?|unit|room|suite|flight|bus|train|route|gate|locker|plate)\\s*(?:is\\s+)?[#:]?\\s*$`,
    `\\b(?:rent|salary|price|cost|costs|bill|fee|paid|paying|spent|owes?|owed|weigh(?:s|ed)?|earns?|earned)\\s+(?:(?:is|was|of|me|about|around)\\s+)?$`,
  ].join('|'),
  'i'
)
const CODE_BEFORE = /(?:\b[A-Z]{1,3}|#)$/
/** 이 말 앞의 네 자리도 마찬가지다 — '2031호', '2045번 버스', '2030 세대', '2045 Oak street', '2000 a month'. */
const NUMBER_AFTER = new RegExp(
  [
    `^\\s*(?:호(?![황전기감])|번(?![창영거])|동(?![안의네])|세대|단지|가구|호선)`,
    `^\\s*(?:k|grams?|g|kg|lbs?|pounds?|sq|sqft|feet|ft)\\b`,
    `^\\s*(?:(?:a|per|each)\\s+(?:day|week|month|year)|/\\s*(?:mo|month|week|yr|year))\\b`,
    `^[-–]\\d{3,}`,
    `^\\s+(?:(?!(?:on|in|at|to|and|or|will|is|for)\\b)[a-z][\\w'.]*\\s+){0,2}(?:street|st|avenue|ave|road|rd|blvd|boulevard|drive|lane|ln|court)\\b`,
    `^\\s+(?:for|on)\\s+(?:the|a|an|this|that|my)\\s+(?:car|bike|phone|laptop|ring|dress|bag|couch|sofa|watch|tv|ticket|tickets|tattoo|repair|repairs)\\b`,
  ].join('|'),
  'i'
)
/** 이 자리의 네 자리 수가 해인가. */
const isYearNumber = (text: string, at: number, length: number): boolean => {
  const before = text.slice(Math.max(0, at - 30), at)
  return !(
    NUMBER_BEFORE.test(before) ||
    CODE_BEFORE.test(before) ||
    NUMBER_AFTER.test(text.slice(at + length, at + length + 60))
  )
}

// ─── 누구의 나이인가 ────────────────────────────────────────────────────────────────────

/**
 * 나이를 셀 사람 — 묻는 사람의 태어난 해, 두 사람 상담이면 상대의 태어난 해와 이름. 그 밖의 사람('애가 8살',
 * 'my mom turns 70')의 나이로는 해를 세지 않는다: 그 사람이 언제 태어났는지 모른다.
 */
export interface AgePeople {
  self: number
  partner?: number
  partnerNames?: readonly string[]
  /** 두 사람이 남녀일 때 저마다의 태어난 해 — '남친'·'he' 는 남자다, 묻는 이가 누구든. */
  bySex?: { he: number; she: number }
}
/** 상대는 부른 말로 적는다 — '남친', 'she', 이름. */
type Whose = 'self' | 'other' | { mate: string }
const HE = /^(?:he|him|husband|boyfriend|bf|남편|신랑|남친|남자\s*친구|오빠|형)$/i
const SHE = /^(?:she|her|wife|girlfriend|gf|아내|와이프|신부|여친|여자\s*친구)$/i
const partnerBorn = ({ mate }: { mate: string }, { partner, bySex }: AgePeople) =>
  (bySex && (HE.test(mate) ? bySex.he : SHE.test(mate) ? bySex.she : undefined)) ?? partner

const KO_KIN =
  '아이|애기|애|아기|아들|딸|자식|조카|손주|손자|손녀|엄마|아빠|어머니|아버지|어머님|아버님|부모님|할머니|할아버지|시어머니|시아버지|장모|장인|언니|누나|동생|친구|상사|사장|팀장|선배|후배|남자|여자|남성|여성|사람|막내|첫째|둘째|전남친|전여친|전남편|전처|강아지|고양이|건물|회사'
const KO_MATE =
  '남편|아내|와이프|신랑|신부|남친|여친|남자\\s*친구|여자\\s*친구|애인|연인|상대방?|그\\s*사람|그분|걔|쟤|얘|그이|오빠|형|자기'
const EN_KIN =
  'sons?|daughters?|kids?|child(?:ren)?|baby|mom|mum|mother|dad|father|parents?|brothers?|sisters?|grand\\w+|uncle|aunt|niece|nephew|cousin|boss|friends?|guys?|man|men|woman|women|girls?|boys?|dude|lady|someone|somebody|coworker|cat|dog|car|house|building|company|ex|they'
const EN_MATE = 'he|she|him|her|husband|wife|boyfriend|girlfriend|bf|gf|partner|fianc[eé]e?|spouse'
const words = (names: readonly string[]): string[] =>
  names.map((n) => n.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).filter(Boolean)
const anyOf = (list: string): RegExp => new RegExp(`^(?:${list})$`, 'i')

/** 한국어 — 나이 앞의 마지막 임자말, 또는 나이에 바로 붙은 사람('28살 남자', '우리 아들 12살'). */
function whoseKo(before: string, after: string, partner: readonly string[]): Whose {
  if (/^\s*(?:짜리|연하|연상|차이|차(?![례가])|많|적은|적어|어린|어려|위|아래)/.test(after))
    return 'other'
  const next = new RegExp(`^\\s*(?:된\\s*|먹은\\s*)?(?:${KO_KIN}|${KO_MATE})`).exec(after)
  if (next) return 'other'
  const mates = [...partner, KO_MATE].join('|')
  const subject = new RegExp(
    `(?<![가-힣])(?:(제가|내가|나는|난|저는|전|나도|저도|우리가|우리는|우린)(?=\\s)|(${KO_KIN})|(${mates}))((?:님|씨)?(?:이가|이는|이|가|은|는|도|께서|께서는)?(?=\\s)|(?:님|씨)?\\s*(?:만\\s*)?$)`,
    'g'
  )
  const last = [...before.matchAll(subject)]
    .filter((m) => m[1] || m[4] || /\s$/.test(before))
    .at(-1)
  if (!last || last[1]) return 'self'
  // 조사 없이 떨어져 있으면('아이 낳고 마흔에') 임자말이 아니다.
  const beside = !before.slice((last.index ?? 0) + last[0].length).trim()
  if (!last[4]?.replace(/님|씨|만|\s/g, '') && !beside) return 'self'
  return last[3] && !last[2] ? { mate: last[3] } : 'other'
}

/** 영어 — 'he turns 45', 'my son is 8 years old', 'a 29 year old guy', 'guy at 45'. */
function whoseEn(before: string, said: string, after: string, partner: readonly string[]): Whose {
  if (/\bi(?:['’]?m|\s)/i.test(said)) return 'self'
  if (new RegExp(`^[\\s-]*(?:${EN_KIN}|${EN_MATE})\\b`, 'i').test(after)) return 'other'
  const mates = [...partner, EN_MATE].join('|')
  const third = /^turns\b|\bold$|y\/o$/i.test(said)
  if (!third) {
    // 'at 45' · 'by 45' — 바로 앞의 사람만('guy at 45 wants a baby').
    const near = new RegExp(`\\b(${EN_KIN}|${mates})\\s+$`, 'i').exec(before)
    return near ? (anyOf(mates).test(near[1]) ? { mate: near[1] } : 'other') : 'self'
  }
  const subject = [
    ...before.matchAll(
      new RegExp(
        `\\b(i|i['’]?m|im|we|who|whos|(?:${EN_KIN})(?=['’\\s])|(?:${mates})(?=['’\\s]))(?![a-z])`,
        'gi'
      )
    ),
  ].at(-1)?.[1]
  if (!subject) return /^turns\b/i.test(said) ? 'other' : 'self'
  if (/^(?:i|i['’]?m|im|we)$/i.test(subject)) return /\ban?\s+$/i.test(before) ? 'other' : 'self'
  return anyOf(mates).test(subject) ? { mate: subject } : 'other'
}

/**
 * 한 질문에서 뽑은 후보 해(글에 나온 순서, 중복 없음). lastYear 는 앞 대화가 짚은 한 해 — '그다음 해'를
 * 여기서 센다. 나이는 말하는 사람의 것만 센다(AgePeople) — 따로 주지 않으면 birthYear 에 태어난 한 사람이다.
 */
export function mentionedYears(
  text: string,
  birthYear: number,
  currentYear: number,
  lastYear?: number,
  ages: AgePeople = { self: birthYear }
): number[] {
  if (!text || !Number.isFinite(birthYear)) return []
  const hits: Array<{ at: number; years: number[] }> = []
  const inLife = (y: number) => y >= birthYear && y <= birthYear + 100
  /** 묻는 한 해를 담는다 — 태어나기 전이나 먼 훗날, 묻기 전에 말해 둔 때는 아니다. */
  const add = (m: RegExpMatchArray, year: number) => {
    const at = m.index ?? 0
    if (inLife(year) && !isTold(text, at, at + m[0].length, year < currentYear))
      hits.push({ at, years: [year] })
  }
  const ageYear = (age: number, whose: Whose = 'self') => {
    const born =
      whose === 'self' ? ages.self : whose === 'other' ? undefined : partnerBorn(whose, ages)
    return born !== undefined && age >= 0 && age <= 100 ? born + age : NaN
  }
  const partner = words(ages.partnerNames ?? [])
  /** 나이가 든 문장의 앞뒤. */
  const around = (m: RegExpMatchArray) => {
    const at = m.index ?? 0
    const before = text.slice(0, at)
    const from = Math.max(...['.', '?', '!', '\n'].map((c) => before.lastIndexOf(c))) + 1
    return { before: before.slice(from), after: text.slice(at + m[0].length) }
  }

  // 1) 네 자리 해 — 1900~2199, 앞뒤에 숫자가 없을 때만('2031', '2031년'; "in '31"·'31년'은 fullYears 가 편다).
  //    돈·수량('$2000', '2000 dollars', '2000원', '2000명')은 해가 아니다.
  for (const m of text.matchAll(
    /(?<![\d$€£₩.,])((?:19|20|21)\d{2})(?![\d,.]\d|\d|\s*(?:%|원|만|명|개|won|dollars?|bucks|usd|krw|people|words|calories|km|miles?)(?![a-z]))/gi
  )) {
    const at = m.index ?? 0
    if (!isBirthYear(text, at, m[0].length) && isYearNumber(text, at, m[0].length))
      add(m, Number(m[1]))
  }

  // 2) 나이 — 'at 45', 'age 45', 'aged 45', 'turn(ing) forty', "when I'm 45", '45 years old'.
  //    시각('at 5 pm', 'at 5:30')은 나이가 아니다. 맨 'at N' 은 N 이 13 이상일 때만 나이로 본다 —
  //    'meeting at 3' 처럼 시각을 단위 없이 쓴 말이 세 살 해의 달 표를 끌어오지 않게.
  const notClock = (rest: string) =>
    !/^\s*(?:[ap]\.?m\b|o'?clock|:\d|%|[.,]\d|(?:percent|mph|km\/?h?|kph|miles?|kg|lbs?|pounds?|degrees?|dollars?|bucks|k|people|minutes?|hours?|days?|weeks?|months?|points?)\b)/i.test(
      rest
    )
  const ageRes: Array<{ re: string; min: number }> = [
    { re: `\\bat\\s+(${EN_NUMBER})\\b`, min: 13 },
    { re: `\\b(?:age(?:\\s+of)?|aged|turn|turns|turning)\\s+(${EN_NUMBER})\\b`, min: 0 },
    {
      re: `\\b(?:when|until|till|before|after|once)\\s+i(?:['’]?m|\\s+(?:am|was|turn|hit|reach))\\s+(${EN_NUMBER})\\b`,
      min: 0,
    },
    { re: `\\bby\\s+(${EN_NUMBER})(?=\\s*(?:[?.!,]|$)|\\s+(?:will|can|do|am)\\s+i\\b)`, min: 20 },
    { re: `\\b(?:i\\s+was\\s+)?(${EN_NUMBER})\\s*(?:years?\\s+old|yrs?\\s+old|y\\/o)\\b`, min: 0 },
    { re: `\\bmy\\s+(\\d{1,3})(?:st|nd|rd|th)\\s+birthday\\b`, min: 0 },
  ]
  for (const { re, min } of ageRes)
    for (const m of text.matchAll(new RegExp(re, 'gi'))) {
      const after = text.slice((m.index ?? 0) + m[0].length)
      const age = enNumber(m[1])
      if (notClock(after) && age >= min)
        add(m, ageYear(age, whoseEn(around(m).before, m[0], after, partner)))
    }
  // 상대의 나이 — "when he's 50", 'when Tom hits 45'. 태어난 해를 아는 두 사람 상담에서만.
  if (ages.partner !== undefined)
    for (const m of text.matchAll(
      new RegExp(
        `\\b(?:when|until|till|before|after|once|by\\s+the\\s+time)\\s+(${[...partner, 'he', 'she'].join('|')})(?:['’]?s|\\s+(?:is|hits|reaches))\\s+(${EN_NUMBER})\\b`,
        'gi'
      )
    ))
      if (notClock(text.slice((m.index ?? 0) + m[0].length)))
        add(m, ageYear(enNumber(m[2]), { mate: m[1] }))
  // KO 나이 — '45살', '45세', '만 45세'(세기·세대는 아님), '마흔에', '서른다섯 살'. '2세'는 아이라는 말이다.
  const koAge = (m: RegExpMatchArray, age: number, unit: RegExp) => {
    const { before, after } = around(m)
    // '지금 3살이야' 는 지금의 나이를 알리는 말이다.
    if (/(?:지금|현재)\s*(?:만\s*)?$/.test(before)) return
    add(m, ageYear(age, whoseKo(before, after.replace(unit, ''), partner)))
  }
  for (const m of text.matchAll(
    /(?<!\d)(?!2세(?!\s*(?:때|에|쯤|경|무렵)))(\d{1,3})\s*(?:살|세)(?![기대])/g
  ))
    koAge(m, Number(m[1]), /^/)
  for (const m of text.matchAll(KO_AGE_WORD))
    koAge(m, koNumber(m[1]) + (m[2] ? koNumber(m[2]) : 0), /^\s*살/)
  for (const m of text.matchAll(KO_AGE_BARE)) koAge(m, koNumber(m[1]), /^/)

  // 3) 나이대 — 'my 40s', "my 40's", 'my forties', 'my late 30s' / '40대', '사십대', '40대 후반'.
  const decadeYears = (decade: number, part?: string, both = false): number[] => {
    let lo = decade
    let hi = decade + 9
    const p = (part ?? '').toLowerCase()
    if (p === 'early' || p === '초반') hi = decade + 3
    else if (p === 'mid' || p === '중반') {
      lo = decade + 3
      hi = decade + 6
    } else if (p === 'late' || p === '후반') lo = decade + 6
    const all: number[] = []
    // '우리 60대엔' — 두 사람의 60대.
    const born = both && ages.partner !== undefined ? [ages.self, ages.partner] : [ages.self]
    for (let y = Math.min(...born) + lo; y <= Math.max(...born) + hi; y++)
      if (inLife(y) && born.some((b) => y - b >= lo && y - b <= hi)) all.push(y)
    // 지금 그 나이대(또는 앞으로)면 올해부터, 통째로 지났으면 처음부터.
    const fromNow = all.filter((y) => y >= currentYear)
    return fromNow.length ? fromNow : all
  }
  const wordDecade = (word: string) => enNumber(word.toLowerCase().replace(/ies$/, 'y'))
  for (const m of text.matchAll(
    /\b(?:my|our)\s+(?:(early|mid|late)[\s-]+)?(?:([1-9]0)['’]?s\b|(twenties|thirties|forties|fifties|sixties|seventies|eighties|nineties)\b)/gi
  )) {
    const decade = m[2] ? Number(m[2]) : wordDecade(m[3])
    if (decade)
      hits.push({ at: m.index ?? 0, years: decadeYears(decade, m[1], /^our/i.test(m[0])) })
  }
  for (const m of text.matchAll(
    /(?<!\d)([1-9]0|이십|삼십|사십|오십|육십|칠십|팔십|구십)\s*대(?:\s*(초반|중반|후반))?/g
  )) {
    const both = /우리(?:가|는|의)?\s*$/.test(text.slice(0, m.index))
    hits.push({ at: m.index ?? 0, years: decadeYears(koNumber(m[1]), m[2], both) })
  }

  // 4) 오늘에서 센 해 — 'next year'·'내년'·'in 3 years'. '올해'는 지난 일을 물을 때만('올해 왜 그렇게
  //    힘들었어요?') — 앞일이면 지금 달부터의 달 줄이 이미 있다.
  const pastHere = (at: number) => asksPast(text, at) || whyOfPast(text, sentenceAt(text, at))
  for (const r of askedRelativeYears(text))
    if ((r.offset !== 0 || pastHere(r.at)) && inLife(currentYear + r.offset))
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
export const YEARS_FROM_LAST: ReadonlyArray<readonly [RegExp, number]> = [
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

/** 때를 묻는 말 — 'When will …', 'ok when', 'which month', '언제', '몇 월'. '언제나'·'몇 년째'는 아니다. */
export const ASKS_WHEN =
  /\bwhen(?:['’]s|\s+(?:will|would|should|shall|can|could|might|may|is|are|am|do|does|did|was|were|exactly|else|then|tho(?:ugh)?|pls|plz|please|about|roughly))\b|\bwhen(?=\s*(?:[?.!,~…]|$))|\bhow\s+soon\b|\b(?:which|what)\s+(?:year|month|age|season)s?\b|\b(?:best|good|right|ideal|better|strongest|luckiest)\s+(?:year|month|time|season|moment)s?\b|언제(?!나|든)|몇\s*(?:월|살|년(?!\s*(?:째|동안|간|전|뒤|후|씩|이나)))|(?:어느|무슨)\s*(?:해|달|때|시기|계절)|(?:좋은|맞는|적당한|알맞은)\s*(?:해|달|때|시기|시점)/i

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

const YEAR4 = '(?:19|20|21)\\d{2}'
/** 달·'도'·철이 붙어 해일 수밖에 없는 두 자리 — '28년 5월', '28년도', '28년 봄'('10년도 더'는 아니다). */
const KO_SHORT_YEAR =
  /(?<![\d.])(\d{2})(?=\s?년(?:\s*\d{1,2}\s*월(?!\s*[급세])|도(?!\s*(?:더|넘|안|못|채))|\s*(?:초|말|봄|여름|가을|겨울|[상하]반기)))/g
/** 햇수일 수도 있는 두 자리 — '28년에', '28년은 어때요', '28, 29년 중에'. 가까운 해만, 십 년 단위는 빼고 받는다. */
const KO_MAYBE_YEAR =
  /(?<![\d.])(\d{2})(?=\s*[,·/]\s*\d{2}년|년(?:에(?!\s*(?:걸|한\s*번|두\s*번))|엔|은|이(?!나|상)|까지|부터|쯤|\s*(?:중(?!반)|어때|어떨|$|[?.!,])))/g
/** "May '28", "in '31" — "the '90s"·"5'11"·"'27'" 은 아니다. */
const EN_SHORT_YEAR = /(?<![\d'’‘])['’‘](\d{2})(?![\w'’"”])/g

/** 두 자리로 적은 해를 네 자리로 편다 — 그대로 두면 '28년 5월'이 가장 먼저 오는 5월로 읽힌다. */
function fullYears(text: string, thisYear: number): string {
  const full = (_: string, digits: string) => String(fullYear(digits, thisYear))
  return text
    .replace(EN_SHORT_YEAR, full)
    .replace(KO_SHORT_YEAR, full)
    .replace(KO_MAYBE_YEAR, (m, digits: string) => {
      const year = fullYear(digits, thisYear)
      return year % 10 && year >= thisYear - 6 && year <= thisYear + 14 ? String(year) : m
    })
}

const KO_MONTH_WORD: Readonly<Record<string, number>> = {
  ...{ 일월: 1, 이월: 2, 삼월: 3, 사월: 4, 오월: 5, 유월: 6, 육월: 6, 칠월: 7, 팔월: 8, 구월: 9 },
  ...{ 시월: 10, 십월: 10, 십일월: 11, 십이월: 12 },
}
/** 점으로 쓴 날짜 뒤에 오면 날짜가 아닌 것 — '3.15억', '4.25점'. */
const KO_UNIT =
  '억|만|천|원|점|배|프로|퍼|킬로|키로|평|시간|년|개월|미터|도(?![가-힣])|인치|그램|리터|대(?![가-힣])|명|개|위|등급|학점'
/**
 * 때를 말하는 다른 꼴을 하나로 — '유월에' → '6월에', '3.15 계약' → '3월 15일 계약', '다담달' → '다다음달',
 * '올 하반기' → '올해 하반기', '토욜' → '토요일', 'the year after 2030' → '2031'. 읽는 쪽은 한 꼴만 안다.
 */
const plainTimes = (text: string): string =>
  text
    .replace(
      /(?<![가-힣])(십[일이]월|[삼사오유육칠팔구시십]월)(?=\s|에|엔|은|는|로|까지|부터|쯤|말|초|중|달|[?.!,]|$)/g,
      (w) => `${KO_MONTH_WORD[w]}월`
    )
    .replace(
      /(?<![가-힣])([일이]월)(?=에(?!서)|엔|\s*(?:초|말|중순)|\s*(?:\d{1,2}|[일이삼]?십[일이삼사오육칠팔구]?)\s*일)/g,
      (w) => `${KO_MONTH_WORD[w]}월`
    )
    .replace(
      new RegExp(
        `(?<![\\d.])(?<!(?:학점|평점|평균|점수|금리|이자|[가-힣]{1,3}[률율]|지수|도수|시력|버전|몸무게|가격|키)(?:이|가|은|는)?\\s*)(1[0-2]|0?[1-9])\\.(0[1-9]|[12]\\d|3[01])(?![\\d.%])(?=\\s*(?!${KO_UNIT})(?:[가-힣]|\\())`,
        'g'
      ),
      (m, month: string, day: string) =>
        Number(day) <= new Date(Date.UTC(2000, Number(month), 0)).getUTCDate()
          ? `${Number(month)}월 ${Number(day)}일`
          : m
    )
    .replace(
      new RegExp(`(?<![\\d.])(0?[1-9]|1[0-2])\\.(1[3-9]|2\\d|3[01])\\.(${YEAR4})(?!\\d)`, 'g'),
      '$1/$2/$3'
    )
    .replace(/다음\s*다음\s*(?=[달주])|(?<!다)다담\s*(?=[달주])|담담\s*(?=[달주])/g, '다다음')
    .replace(/(?<![가-힣])담(?=[달주](?![가-힣]*[다라]))/g, '다음')
    .replace(/(?<![가-힣])올\s*(?=한\s*해|[상하]반기|봄|여름|가을|겨울)/g, '올해 ')
    .replace(/([월화수목금토일])욜/g, '$1요일')
    .replace(
      new RegExp(`\\bthe\\s+year\\s+(after|before)\\s+(${YEAR4})\\b`, 'gi'),
      (_, side, year) => String(Number(year) + (/after/i.test(side) ? 1 : -1))
    )

/** 붙여 넣은 긴 글은 앞뒤만 읽는다 — 물음은 처음이나 끝에 있고, 때마다 글 전체를 다시 훑는 일이 길어지지 않게. */
const readable = (text: string): string =>
  text.length > 4000 ? `${text.slice(0, 2000)}\n${text.slice(-2000)}` : text

const askedOf = (t: TimeText, thisYear: number): AnsweredQuestion => {
  const { text, answer } = typeof t === 'string' ? { text: t, answer: '' } : t
  return { text: fullYears(plainTimes(readable(text)), thisYear), answer }
}
/** 때를 읽을 글 — 한 꼴로 고친 것(plainTimes), 두 자리 해는 네 자리로, 긴 글은 앞뒤만. 질문이 없으면 ''. */
export const timeWords = (t: TimeText | undefined, thisYear: number): string =>
  t === undefined ? '' : askedOf(t, thisYear).text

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

interface YearOptions {
  birthYear: number
  currentYear: number
  ages?: AgePeople
}

/**
 * 대화가 짚은 해 — 이번 질문이 짚은 해가 있으면 그것, 없으면 앞선 질문 가운데 가장 최근에 짚은 해('그럼 그해
 * 여름은?' 같은 이어 묻기). 해를 짚지 않고 때를 물은 앞 질문은 그 답이 말한 해로 읽는다.
 */
function askedYears(texts: readonly TimeText[], opts: YearOptions): number[] {
  let years: number[] = []
  for (const { text, answer } of texts.map((t) => askedOf(t, opts.currentYear)).reverse()) {
    const last = years.length === 1 ? years[0] : undefined
    const named = mentionedYears(text, opts.birthYear, opts.currentYear, last, opts.ages)
    // 해를 새로 짚었으면(창 안의 해나 '올해'뿐이어도) 앞의 해를 끌어오지 않는다.
    if (named.length || askedRelativeYears(text).length) years = named
    else if (answer) {
      const said = answerYear(answer, opts.currentYear)
      if (said !== undefined) years = [said]
    }
  }
  return years
}

/** 이보다 많은 해를 짚으면 여러 해를 통째로 묻는 말이다('my forties', '60대 후반') — 달이 아니라 해로 답한다. */
const MOST_SINGLE_YEARS = 3

/** 여러 해를 통째로 묻는 질문의 해들 — 아니면 빈 목록. 해마다 표에 적지 않은 먼 해의 줄을 붙일 때 쓴다. */
export function pickStretchYears(texts: readonly TimeText[], opts: YearOptions): number[] {
  const years = askedYears(texts, opts)
  return years.length > MOST_SINGLE_YEARS ? years : []
}

/**
 * 그해 달마다를 붙일 해 — 대화가 짚은 해 가운데 12개월 창에 이미 든 해(isCovered)를 뺀 것, 많아야 max 개.
 * 여러 해를 통째로 물으면('my 40s') 첫 두 해의 달 스물넷은 답이 아니다 — 그 해들의 줄이 따로 있으면
 * (hasYearRow) 붙이지 않고, 없으면 그 첫 두 해(지금 그 나이대면 올해부터)를 붙인다.
 */
export function pickDetailYears(
  texts: readonly TimeText[],
  opts: YearOptions & {
    isCovered: (year: number) => boolean
    /** 해마다 표나 이번 턴의 해 줄이 그 해를 싣는가. */
    hasYearRow?: (year: number) => boolean
    max?: number
  }
): number[] {
  const years = askedYears(texts, opts)
  if (years.length > MOST_SINGLE_YEARS && years.some((y) => opts.hasYearRow?.(y))) return []
  return years.filter((y) => !opts.isCovered(y)).slice(0, opts.max ?? 2)
}

// ─── 질문 속 달 ─────────────────────────────────────────────────────────────────────────

/** 질문이 짚은 달 — month 는 1~12. */
export interface NamedMonth {
  year: number
  month: number
}

const DAY_NO = '\\d{1,2}(?:st|nd|rd|th)?'
/** 달 이름으로만 쓰는 온전한 낱말 — 앞뒤 말이 없어도 달이다. */
const EN_SURE = /^(?:january|february|july|september|october|november|december)$/i
/** 이 말 뒤의 달 이름은 늘 달이다('in march', 'next may'). */
const EN_CUE =
  /(?:^|[^a-z])(?:in|by|until|till|during|early|late|mid|since|of|next|last|before|after|past|(?:up)?coming)[\s-]+$/i
/** 이 말 뒤의 달 이름은 사람이나 동사가 아닐 때만 달이다('this May', 'how is june'). */
const EN_WEAK_CUE =
  /(?:^|[^a-z])(?:this|is|was|will|how['’]?s|what['’]?s|about|around|for|from|to|through|on|or|and|vs\.?|versus|between|whole|entire|my|our)[\s-]+$|[,/&–-]\s*$/i
/** 소문자 'may'·'march' 는 동사이기도 하다 — 동사가 올 수 없는 자리('is may …', 'about march')의 것만 달이다. */
const EN_VERB_MONTH = /^(?:may|mar(?:ch)?)$/
const EN_NOT_A_VERB =
  /(?:^|[^a-z])(?:is|was|(?:how|what)\s+will|how['’]?s|what['’]?s|about|around|for|from|between|whole|entire|my|our)[\s-]+$/i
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
/** 달 이름 바로 뒤의 '내년' — 'March next year'. */
const EN_YEAR_WORD_AFTER = /^,?\s*(?:of\s+)?(?:next|this|last)\s+year\b/i
/** 달 이름만으로 된 물음 — 'march?', 'and june?', 'how about may?'. */
const EN_ONLY_BEFORE =
  /(?:^|[.?!,]\s*)(?:(?:and|or|then|so|ok(?:ay)?|what\s+about|how\s+about)\s+)*$/i
const EN_ONLY_AFTER = /^\s*(?:[?.!]|$)/
const EN_DAY_BEFORE = new RegExp(`(?<![\\d:])${DAY_NO}\\s+(?:of\\s+)?$`, 'i')
const EN_MONTH_NEXT = new RegExp(
  `^\\s*(?:or|and|to|through|until|vs\\.?|[-–/,&])\\s*(?:${EN_MONTH})\\b`,
  'i'
)
/** 'June'·'April'이 사람 이름인 말 — 'Will April come back?', 'Is June the one?', 'about June and me'. */
const EN_PERSON_AFTER =
  /^\s+(?:and\s+(?:i|me)\b|(?:the\s+one|my\s+(?:soul\s?mate|type|person))\b|(?:(?:ever|still|really|actually|secretly)\s+)?(?:(?:like(?!\s*(?:for|in|at|with|[?.!,]|$))|love|miss|trust|forgive|marry|dump|cheat|cheating|flirting|jealous|honest|loyal|faithful|single|married)\b|(?:come|coming)\s+back\b|(?:call|text|leave|want|hate|cheated\s+on|mad\s+at|angry\s+(?:at|with)|into|over)\s+me\b|in\s+love\b|reach\s+out\b))/i
/** 때를 말하는 문장의 임자말 — 'April is your month', 'June looks best'. */
const EN_MONTH_IS =
  /^\s+(?:is|looks|would\s+be|brings|has|gives|opens|comes)\b[^.?!\n]{0,40}\b(?:month|days?|best|strongest|better|window|smooth(?:er|est)?|open|ahead|first)\b/i
const EN_PERSON_BEFORE = /\b(?:i|me|you|he|him|she|her|they|them)\s+and\s+$/i
/** 둘 중 한 사람의 이름과 같은 달 이름은 이 말 뒤나 해·날짜가 붙은 자리에서만 달이다('in June', 'June 5'). */
const EN_CUE_FOR_NAME = /(?:^|[^a-z])(?:in|by|until|till|during|early|late|mid|next|last)[\s-]+$/i
/** 태어난 날을 말하는 자리 — 그 달은 묻는 달이 아니다. */
const BIRTH_BEFORE =
  /\b(?:born|birthday|b-?day|birth\s*date|dob)\b[^.?!]{0,20}$|(?:생일|생년월일|출생)[^.?!]{0,12}$/i
const BIRTH_AFTER = /^\s*(?:\d{1,2}\s*일\s*)?(?:생|출생|에?\s*태어)/

/**
 * 숫자 날짜 — 미국식으로 달이 먼저다: '3/15', '3 / 15', '3/15/27', '3/15/2027'. 주소·금액의 일부가 아닐 때만.
 * 날이 13 이상이면 날짜고, 12 이하면 분수나 점수('1/2 of', '7/10')로도 읽히니 날짜 자리일 때만 받는다.
 */
const SLASH_DATE = new RegExp(
  `(?<![\\d./$€£₩])(0?[1-9]|1[0-2])\\s?\\/\\s?(0?[1-9]|[12]\\d|3[01])(?:\\s?\\/\\s?(${YEAR4}|\\d{2}))?(?![\\d/]|\\.\\d)`,
  'g'
)
/** 날이 몇이든 치수나 몫 — '3/16 inch', '1/3 of my salary'('3/5 of next year' 는 날짜다). */
const SIZE_AFTER =
  /^\s*(?:%|(?:an?\s+)?(?:cups?|inch(?:es)?|miles?|pounds?|lbs?)\b|of\b(?!\s+(?:next|this|last)\s+year|\s+(?:19|20|21)\d{2}))/i
/** 날이 12 이하일 때만 분수·점수 — '1/2 the price', '3/4 done', '8/10 would recommend', '2/3 정도'. */
const SHARE_AFTER =
  /^\s*(?:"|″|(?:done|full|empty|way|off|odds|stars?|points?|hours?|time|would\s+recommend)\b|an?\s+(?:hour|day|week|month|year)\b(?!\s+to\b)|the\s+(?:price|cost|size|time|work|money|pay|rent|way|amount)\b|정도|만큼|이상|이하|씩|의)/i
/** 날짜 자리 — 앞이 문장 처음·'on'·'until'·'due'·'wedding'·요일·다른 날짜거나, 뒤가 '?'·시각·다른 날짜·'에/은/까지'. */
const DATE_SPOT_BEFORE =
  /(?:^|[.?!:;(\n])\s*$|(?:^|[^a-z])(?:on|by|until|till|since|before|after|from|to|through|between|is|was|about|around|for|this|next|last|and|or|vs\.?|versus|due|wedding|party|surgery|interview|appointment|flight|trip|deadline|com(?:es?|ing)|(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?|dates?|days?)[\s,]+(?:the\s+)?$|[-–~,&]\s*$/i
const DATE_SPOT_AFTER =
  /^\s*(?:\?|(?:at|or|to|through|until)\s+\d|of\s+(?:next|this|last|\d{4})\b|[-–~]\s*\d|(?:에|까지|부터|은|는|날|일)(?![가-힣])|(?:에|까지|부터|은|는|이후|이전|어때|괜찮))/i

/** 9/11 은 2001년의 그날일 때가 많다 — 앞날을 묻는 문장에서만 날짜다('Is 9/11 a good day to sign?'). */
const THAT_DAY = /\b(?:since|made|attacks?|terror\w*|towers?|survivors?)\b|테러|사건|참사/i
function asksOfSeptember11(text: string, at: number): boolean {
  const own = sentenceAt(text, at)
  const asks =
    /^[^.?!\n]*\?/.test(text.slice(at)) ||
    /\b(?:should|can|could)\b/i.test(own) ||
    ASKS_AHEAD.test(own)
  return asks && !THAT_DAY.test(own) && !ASKS_PAST.test(own) && own.search(PAST_VERB) < 0
}

interface MonthHit {
  at: number
  end: number
  month: number
  /** 달 바로 옆에 적힌 해. */
  year?: number
  /** 'last March' — 가장 최근의 그 달, 'this March' — 올해의 그 달, 'next March' — 오늘 뒤 처음 오는 그 달. */
  cue?: 'last' | 'this' | 'next'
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
function monthHits(
  text: string,
  today: NamedMonth,
  last?: NamedMonth,
  names: readonly string[] = [],
  written = false
): MonthHit[] {
  const hits: MonthHit[] = []
  // 달로 읽을지는 바로 앞 낱말들로 갈린다 — 긴 글을 달마다 처음부터 훑지 않는다.
  const beforeOf = (at: number) => text.slice(Math.max(0, at - 60), at)
  const add = (m: RegExpMatchArray, hit: Omit<MonthHit, 'at' | 'end'>) => {
    const at = m.index ?? 0
    const end = at + m[0].length
    if (hit.month < 1 || hit.month > 12) return
    if (!written && (BIRTH_BEFORE.test(beforeOf(at)) || BIRTH_AFTER.test(text.slice(end)))) return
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
    const alone = EN_ONLY_AFTER.test(after)
    const verb =
      EN_VERB_MONTH.test(m[1]) &&
      !EN_NOT_A_VERB.test(before) &&
      !(alone && /\bthis\s+$/i.test(before))
    const next = EN_MONTH_NEXT.test(after)
    const dated =
      !!year ||
      EN_DAY_AFTER.test(after) ||
      EN_YEAR_WORD_AFTER.test(after) ||
      EN_DAY_BEFORE.test(before)
    const isMonth = names.includes(m[1].toLowerCase())
      ? EN_CUE_FOR_NAME.test(before)
      : EN_SURE.test(m[1]) ||
        (alone && EN_ONLY_BEFORE.test(before)) ||
        (/^[A-Z]/.test(m[1]) && EN_MONTH_IS.test(after)) ||
        EN_CUE.test(before) ||
        next ||
        (!verb &&
          EN_WEAK_CUE.test(before) &&
          !EN_PERSON_AFTER.test(after) &&
          !EN_PERSON_BEFORE.test(before))
    if (!dated && !isMonth) continue
    const cue = /\b(last|this|next|(?:up)?coming)\s+$/i.exec(before)?.[1].toLowerCase()
    add(m, {
      month: EN_MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1,
      ...(year ? { year: Number(year) } : {}),
      ...(cue ? { cue: cue === 'last' || cue === 'this' ? cue : 'next' } : {}),
    })
  }

  // 2) 한국어 '5월'('3, 4월'의 3 도) — '월급'·'월세'는 아니다. '6개월'은 '개'가 끼어 걸리지 않는다.
  for (const m of text.matchAll(
    /(?<!\d)(\d{1,2})\s*(?:월(?!\s*(?:급|세|생|령))|(?=[,·]\s*\d{1,2}\s*월))/g
  )) {
    const before = beforeOf(m.index ?? 0)
    const y = new RegExp(`(${YEAR4})\\s*년(?:도)?\\s*$`).exec(before)
    add(m, {
      month: Number(m[1]),
      ...(y ? { year: Number(y[1]) } : {}),
      ...(/(?:지난|저번)\s*$/.test(before) ? { cue: 'last' as const } : {}),
      ...(/(?:^|[^가-힣])(?:다가|돌아)?오는\s*$/.test(before) ? { cue: 'next' as const } : {}),
    })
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
  // 날이 먼저인 날짜 — 점으로 이은 '05.03.2027'(3월 5일)과 날이 13 이상인 '15/3/2027'.
  for (const m of text.matchAll(
    new RegExp(`(?<![\\d./-])(\\d{1,2})([./-])(0?[1-9]|1[0-2])\\2(${YEAR4})(?!\\d)`, 'g')
  )) {
    const day = Number(m[1])
    if (day <= 31 && (m[2] === '.' ? day >= 1 : day > 12))
      add(m, { year: Number(m[4]), month: Number(m[3]) })
  }
  for (const m of text.matchAll(SLASH_DATE)) {
    const at = m.index ?? 0
    const [month, day] = [Number(m[1]), Number(m[2])]
    const after = text.slice(at + m[0].length)
    const isDate =
      !!m[3] ||
      (month === 9 && day === 11
        ? asksOfSeptember11(text, at)
        : !SIZE_AFTER.test(after) &&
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
  [/\bthe\s+year\s+after\s+next\b/gi, 2],
  [/내후년|(?<!내)후년/g, 2],
  [/내년/g, 1],
  [/올해/g, 0],
  [/재작년/g, -2],
  [/(?<!재)작년|지난해/g, -1],
]

/** 햇수로 센 해와 그 방향 — 'in 3 years', 'ten years from now', '2 years ago', '3년 뒤', '5년 전'. */
const KO_COUNT =
  '(?<![\\d십~–-])(\\d{1,2}|이십|삼십|(?<![일이삼사오육칠팔구])십[일이삼사오육칠팔구]|[일이삼사오육칠팔구십])\\s*년\\s*'
const COUNTED_YEARS: ReadonlyArray<readonly [RegExp, 1 | -1]> = [
  [new RegExp(`\\bin\\s+(?:about\\s+)?(${EN_NUMBER})\\s+(?:years?|yrs?)\\b(?!\\s+of\\b)`, 'gi'), 1],
  [new RegExp(`\\b(${EN_NUMBER})\\s+(?:years?|yrs?)\\s+from\\s+(?:now|today)\\b`, 'gi'), 1],
  [new RegExp(`\\b(${EN_NUMBER})\\s+(?:years?|yrs?)\\s+ago\\b`, 'gi'), -1],
  [new RegExp(`${KO_COUNT}(?:쯤|정도)?\\s*(?:뒤|후(?![배반원])|있다가)`, 'g'), 1],
  [new RegExp(`${KO_COUNT}전(?![세쟁역공문])`, 'g'), -1],
]

/** 오늘에서 센 해 — 자리와 올해와의 차이. */
const relativeYears = (
  text: string
): Array<{ at: number; end: number; offset: number; counted?: true }> => {
  const spot = (m: RegExpMatchArray) => ({ at: m.index ?? 0, end: (m.index ?? 0) + m[0].length })
  return [
    ...RELATIVE_YEARS.flatMap(([re, offset]) =>
      [...text.matchAll(re)].map((m) => ({ ...spot(m), offset }))
    ),
    ...COUNTED_YEARS.flatMap(([re, sign]) =>
      [...text.matchAll(re)].map((m) => ({
        ...spot(m),
        counted: true as const,
        offset: sign * (/[가-힣]/.test(m[1]) ? koNumber(m[1]) : enNumber(m[1])),
      }))
    ),
  ]
}
/** 그 가운데 묻는 해 — 'We met last year' 의 작년은 아니다. */
const askedRelativeYears = (text: string) =>
  relativeYears(text).filter((r) => !isTold(text, r.at, r.end, r.offset < 0))

/** 글이 짚은 한 해들과 그 자리 — 네 자리 해와 'next year'·'내년'(나이·나이대는 한 해가 아니다). */
const singleYears = (text: string): Array<{ at: number; year?: number; offset?: number }> => [
  ...[...text.matchAll(new RegExp(`(?<![\\d$€£₩.,])(${YEAR4})(?!\\d)`, 'g'))]
    .filter((m) => !isBirthYear(text, m.index ?? 0, m[0].length))
    .filter((m) => isYearNumber(text, m.index ?? 0, m[0].length))
    .map((m) => ({ at: m.index ?? 0, year: Number(m[1]) })),
  ...relativeYears(text),
]

/** 두 달이 구간('March to June', '3월부터 6월까지')으로 이어졌나 — 그 사이 달들까지 묻는 말이다. */
const RANGE_JOIN =
  /^\s*(?:to|through|thru|until|till|[-–~]|부터|에서)\s*(?:early|mid|late)?[\s-]*$/i
const KO_RANGE = /(?<!\d)\d{1,2}\s*[~–-]\s*\d{1,2}\s*월/

/** 해와 그 달이 이만큼 가까우면 함께 적힌 것이다 — '2028년 2월', 'September 14, 2029', 'next year in March'. */
const YEAR_BESIDE = 16

const sameMonth = (a: MonthHit, b: MonthHit): boolean =>
  a.month === b.month && (a.year ?? b.year) === (b.year ?? a.year)

interface MonthOptions {
  birthYear: number
  today: string
  /** 앞 대화가 짚은 한 해 — 해 없이 말한 달은 그 해의 달이다. */
  fallbackYear?: number
  /** 앞 대화가 마지막으로 짚은 달 — '그다음 달'을 여기서 세고, 12월 뒤의 '1월은요?'는 다음 해로 읽는다. */
  lastMonth?: NamedMonth
  /** 이야기하는 사람들의 이름 낱말(소문자) — 'June'이 짝의 이름이면 'Is June the one?'은 6월이 아니다. */
  names?: readonly string[]
  ages?: AgePeople
  /**
   * 묻는 때가 아니라 적힌 때를 모두 읽나 — 태어난 날의 자리도 내고, 부르는 쪽이 가린다(writtenMonths). 다른 문장의 해가 이 달의
   * 해인지 글로는 정할 수 없으면 'near' 는 그 해, 'next' 는 다음에 오는 그달로 읽는다.
   */
  written?: YearReading
  /**
   * 다른 문장에서 말해 둔 지난 해는 이 달의 해가 아니다(근거 구성만) — '2021년에 만났어요. 7월 며칠이 좋아요?' 는 오는
   * 7월이다. 지난 일을 묻는 글과 물은 해('2024년 3월은 어떤 달이었어요? 9월은요?')는 그대로 읽는다.
   */
  toldYears?: true
}
type YearReading = 'near' | 'next'
/** 이 자리의 말이 든 문장은 물음이다. */
const IN_A_QUESTION = /^[^.!\n]*[?？]/

/** 해를 글이나 앞 대화에서 얻은 달인가(dated) — 아니면 오늘에서 센 달이다. told 는 isTold 의 달. */
type DatedMonth = NamedMonth & {
  at: number
  end: number
  dated: boolean
  told: boolean
  fromToday: boolean
}
const isAsked = (m: DatedMonth): boolean => !m.told

/**
 * 글이 짚은 달들. 구간은 달 줄이 답하므로 내지 않는다(ranges 면 낸다 — 답이 말한 '8월 초부터 9월 초'). everyPlace 면
 * 같은 달을 두 번 말한 자리도 다 낸다.
 */
function datedMonths(
  text: string,
  opts: MonthOptions,
  ranges = false,
  everyPlace = false
): DatedMonth[] {
  if (!text) return []
  const [ty, tm, td] = opts.today.split('-').map(Number)
  const hits = monthHits(text, { year: ty, month: tm }, opts.lastMonth, opts.names, !!opts.written)
  // 두 날이 한 달 안이면('3/15-3/20') 그 달의 날 줄이 답이다 — 달과 달 사이만 구간이다.
  const isRange = hits.some(
    (h, i) =>
      i > 0 && !sameMonth(hits[i - 1], h) && RANGE_JOIN.test(text.slice(hits[i - 1].end, h.at))
  )
  if (!ranges && (isRange || KO_RANGE.test(text))) return []
  const oneMonth = hits.every((h) => sameMonth(hits[0], h))
  if (!ranges && !oneMonth && /\bbetween\b/i.test(text.slice(0, hits[0].at))) return []
  const lateDecember = tm === 12 && td >= 15
  const years = singleYears(text)
  // 앞에서 짚은 달이 연말이면 두 달 안의 연초는 다음 해다('2031년 12월' 뒤의 '1월은요?').
  const { fallbackYear, lastMonth: last } = opts
  const followedYear = (month: number): number | undefined =>
    fallbackYear !== undefined && last?.year === fallbackYear && month + 12 - last.month <= 2
      ? fallbackYear + 1
      : fallbackYear
  const toldYears = !!opts.toldYears && asksOfPast(text) === null
  /** 적힌 때 — 가까이 적힌 해(near, said)에서 본 이 달의 해. 다음에 오는 그달로 읽을 것이면 undefined. */
  const writtenYear = (h: MonthHit, near: { at: number }, said: number, past: boolean) => {
    const next = opts.written === 'next'
    const now = ty * 12 + tm
    const apart = sentenceAt(text, near.at) !== sentenceAt(text, h.at)
    const beside = (x: MonthHit) => Math.abs(x.at - near.at)
    const own = hits
      .filter((x) => beside(x) <= YEAR_BESIDE)
      .sort((a, b) => beside(a) - beside(b))[0]
    // '2027년 12월 31일로 끝나요. 1월 10일에 …' — 그 해와 함께 적힌 달과 해를 넘겨 이어진다.
    const gap = own ? h.month - own.month : 0
    const year = gap <= -10 ? said + 1 : apart && gap >= 10 ? said - 1 : said
    // '2026년 11월에 헤어졌고 2월 14일에 다시 만났어요' — 지난 일은 차례대로 말하기 쉽다.
    if (
      past &&
      next &&
      year === said &&
      gap < 0 &&
      own.at < h.at &&
      (said + 1) * 12 + h.month <= now
    )
      return said + 1
    if (past || said < ty || !apart) return year
    return next || year * 12 + h.month < now ? undefined : year
  }
  const yearFor = (h: MonthHit): { year: number; dated: boolean } => {
    const past = asksPast(text, h.at) || tellsPast(text, h.at, h.end)
    const thisYearOf = (month: number) => (lateDecember && !past && month !== 12 ? ty + 1 : ty)
    if (h.year !== undefined) return { year: h.year, dated: !h.fromToday }
    if (h.cue === 'last') return { year: h.month < tm ? ty : ty - 1, dated: true }
    if (h.cue === 'this') return { year: thisYearOf(h.month), dated: true }
    if (h.cue === 'next') return { year: h.month > tm ? ty : ty + 1, dated: true }
    const near = [...years].sort((a, b) => Math.abs(a.at - h.at) - Math.abs(b.at - h.at))[0]
    if (near) {
      const said = near.year ?? (near.offset === 0 ? thisYearOf(h.month) : ty + near.offset!)
      const year = opts.written ? writtenYear(h, near, said, past) : said
      // 지난 해를 말한 뒤 앞날을 물으면('작년엔 왜 힘들었죠? 3월엔 나아질까요?') 그 해의 달이 아니다.
      // '2019년에 만났어요. 6월 12일에 결혼해요.' — 다른 문장의 지난 해는 지난 일을 말하는 달의 것이다.
      const apart =
        !past &&
        (opts.written || (toldYears && !IN_A_QUESTION.test(text.slice(near.at)))) &&
        sentenceAt(text, near.at) !== sentenceAt(text, h.at)
      const ahead = apart || ASKS_AHEAD.test(sentenceAt(text, h.at))
      if (year !== undefined && (year >= ty || !ahead)) return { year, dated: true }
    }
    // 방금 말한 바로 그 달이면 같은 달이다('3월에 이직해도 돼요?' 뒤의 '3월은 왜요?').
    if (last?.month === h.month) return { year: last.year, dated: last.year === fallbackYear }
    // 이어 묻는 해라도 때가 맞아야 한다 — 앞날 이야기 뒤의 'How was March?'는 지난 3월, 지난 이야기 뒤의
    // 'Will March be better?'는 오는 3월이다.
    const followed = followedYear(h.month)
    if (followed !== undefined) {
      const away = (followed - ty) * 12 + h.month - tm
      const wrongSide = away > 0 ? past : away < 0 && ASKS_AHEAD.test(sentenceAt(text, h.at))
      if (!wrongSide) return { year: followed, dated: true }
    }
    if (past) return { year: h.month <= tm ? ty : ty - 1, dated: true }
    return { year: h.month >= tm ? ty : ty + 1, dated: false }
  }
  const out: DatedMonth[] = []
  for (const h of hits) {
    const place = { at: h.at, end: h.end, fromToday: !!h.fromToday }
    const when = { ...place, month: h.month, ...yearFor(h) }
    const over = when.year < ty || (when.year === ty && when.month < tm)
    const named = { ...when, told: isTold(text, h.at, h.end, over) }
    if (named.year < opts.birthYear || named.year > opts.birthYear + 100) continue
    if (everyPlace || !out.some((x) => x.year === named.year && x.month === named.month))
      out.push(named)
  }
  return out
}

/**
 * 글이 짚은 달들(나온 순서, 중복 없음). 해가 붙지 않은 달은 — 같은 글에 해가 있으면 가장 가까운 그 해,
 * 없으면 이어 묻는 해(fallbackYear: 앞 대화가 짚은 한 해), 그것도 없으면 오늘부터 가장 먼저 오는 그 달
 * ('last March' 와 지난 일을 묻는 'How was March?' 는 가장 최근의 그 달). 12월 하순의 '올해'는 지난 일을
 * 물을 때 말고는 다가오는 해다('# 오늘' 줄과 같은 규칙).
 * 구간으로 이어진 달은 달 줄이 답하므로 내지 않는다.
 */
export function mentionedMonths(text: string, opts: MonthOptions): NamedMonth[] {
  return datedMonths(text, opts)
    .filter(isAsked)
    .map(({ year, month }) => ({ year, month }))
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
  for (const { text, answer } of earlier.map((t) => askedOf(t, thisYear)).reverse()) {
    const named = datedMonths(text, {
      ...opts,
      fallbackYear: focus.year,
      lastMonth: focus.months.at(-1),
    }).filter(isAsked)
    const years = mentionedYears(text, opts.birthYear, thisYear, focus.year, opts.ages)
    if (named.length) {
      focus = focusOn(named)
      continue
    }
    const year = years.length === 1 ? years[0] : answer ? answerYear(answer, thisYear) : undefined
    const said = answer
      ? answerHead(answer)
          .map((p) =>
            datedMonths(p, { ...opts, fallbackYear: year ?? focus.year }, true).filter(isAsked)
          )
          .find((months) => months.length)
      : undefined
    const months = (said ?? []).filter((m) => year === undefined || m.year === year)
    if (months.length) focus = focusOn(months)
    else if (year !== undefined) focus = { year, months: [] }
    else if (years.length || askedRelativeYears(text).length) focus = { months: [] }
  }
  return focus
}

/** 달을 새로 짚지 않고 '며칠이 좋아요?', 'give me dates'처럼 날을 이어 묻는 말. */
export const ASKS_FOR_DAYS =
  /\b(?:which|what|best|worst|good|bad|lucky|exact|specific)\b[^.?!]{0,24}\b(?:days?|dates?)\b|\b(?:give|show|pick|send)\s+(?:me\s+)?(?:(?:some|a\s+few|the|exact)\s+)?(?:days|dates)\b|\b(?:which|what)\s+week\b|며칠|몇\s*일|날짜|무슨\s*날|어느\s*날|좋은\s*날|나쁜\s*날|피할\s*날|길일|택일/i
/** 달 없이 말한 날 — 'the 15th', '23일은요?'. 차례('the 2nd house')와 기간('3일 뒤')은 아니다. */
export const DAY_ALONE =
  /\bthe\s+([12]?\d|3[01])(?:st|nd|rd|th)\b(?!\s+(?:of|century|house|birthday|anniversary|grade|floor|street|avenue|time|child|kid|baby|son|daughter|marriage|wife|husband|date|job|person|place|year|month|week|day|one|card|sign|degree|half|quarter|round)\b)|(?<!\d|월\s*)([12]?\d|3[01])\s*일(?=\s*(?:$|[?.!,~]|(?:은|는|에|이|날|쯤|까지|부터|엔|도|밤|낮|아침|저녁|오전|오후|어때|괜찮)))/i

/** 오늘부터 처음 오는 그 날짜의 달('the 15th' → 이번 달이나 다음 달). */
function nextMonthWithDay(day: number, today: string): NamedMonth {
  const [y, m, d] = today.split('-').map(Number)
  let n = day >= d ? 0 : 1
  while (day > new Date(Date.UTC(y, m + n, 0)).getUTCDate()) n++
  return shiftMonth(y, m, n)
}

/** 물음이 때를 묻거나, 앞에서 말한 때를 가리키거나, 그 일이 괜찮은지 묻는 말('5월로 잡았어요. 괜찮을까요?'). */
const ASKS_OF_TIME =
  /\b(?:good|great|bad|ok(?:ay)?|right|wrong|fine|smart|wise|better|worse|risky|lucky|that|it|when|then|days?|dates?|weeks?|weekends?|months?|times?|timing|before|after|until|by|soon|now|today|tomorrow|spring|summer|fall|autumn|winter)\b|언제|그\s*(?:때|달|날|주|시기|무렵|전|후|안|동안)|날|며칠|시기|시점|타이밍|주말|(?:이번|다음)\s*(?:주|달)|(?:기|는|은|던)\s*전|까지|부터|봄|여름|가을|겨울|괜찮|좋|나쁘|나쁜|맞을|맞나|맞는|옳|무리|그게|그거|이게/i
/**
 * 달은 사정을 말할 때 나왔을 뿐이고 물음은 때를 묻지 않는가 — '내년 3월에 군대에 가요. 제가 기다릴 수
 * 있을까요?'. 그 달의 줄은 달마다 표에 늘 있으므로 날마다 표까지 붙이지 않는다.
 */
function namedInPassing(text: string, opts: MonthOptions): boolean {
  const asking = askingPart(text)
  if (asking === text || ASKS_OF_TIME.test(asking) || asksBack(asking)) return false
  return !mentionedMonths(asking, opts).length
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
    /** 이야기하는 사람들의 이름 — 달과 같은 이름('June')을 달로 읽지 않게. */
    names?: ReadonlyArray<string | null | undefined>
    ages?: AgePeople
    toldYears?: true
    /** 이미 다른 줄이 그 달의 남은 날을 다 싣는가(## DAILY 14일). */
    isCovered?: (m: NamedMonth) => boolean
    max?: number
  }
): NamedMonth[] {
  const max = opts.max ?? 2
  const pick = (list: NamedMonth[]) =>
    list.length > max ? [] : list.filter((m) => !opts.isCovered?.(m))
  if (!texts.length) return []
  const { text } = askedOf(texts[0], Number(opts.today.slice(0, 4)))
  const names = (opts.names ?? []).flatMap((n) => (n ?? '').toLowerCase().split(/[^a-z]+/))
  const focus = focusOf(texts.slice(1), { ...opts, names })
  const named = mentionedMonths(text, {
    ...opts,
    names,
    fallbackYear: focus.year,
    lastMonth: focus.months.at(-1),
  })
  if (named.length) return namedInPassing(text, { ...opts, names }) ? [] : pick(named)
  if (singleYears(text).length) return []
  const alone = DAY_ALONE.exec(text)
  // 태어난 날('생일은 23일', 'born on the 3rd of May')은 묻는 날이 아니다.
  const asked = !!alone && !BIRTH_BEFORE.test(text.slice(0, alone.index))
  if (focus.months.length) return asked || ASKS_FOR_DAYS.test(text) ? pick(focus.months) : []
  const day = asked ? Number(alone[1] ?? alone[2]) : 0
  return day && focus.year === undefined ? pick([nextMonthWithDay(day, opts.today)]) : []
}

/** 이번 질문이 달을 말한 자리마다 — 해가 정해진 달과 그 자리. 사정으로만 나온 달과 말해 둔 지난 일은 없다. */
export interface SaidMonth extends NamedMonth {
  at: number
  end: number
  /** 어느 해의 달인지 정해졌나 — 아니면 해 없이 말한 달이라 오늘 뒤에 처음 오는 그달이다. */
  dated: boolean
}
/** 날짜를 읽는 쪽(askedDays)이 달과 같은 잣대로 해를 알게. 구간의 달들도 낸다. */
export function saidMonths(
  texts: readonly TimeText[],
  opts: Pick<MonthOptions, 'birthYear' | 'today' | 'ages' | 'toldYears'> & {
    names?: ReadonlyArray<string | null | undefined>
  }
): SaidMonth[] {
  const text = timeWords(texts[0], Number(opts.today.slice(0, 4)))
  if (!text) return []
  const names = (opts.names ?? []).flatMap((n) => (n ?? '').toLowerCase().split(/[^a-z]+/))
  const focus = focusOf(texts.slice(1), { ...opts, names })
  const own = { ...opts, names, fallbackYear: focus.year, lastMonth: focus.months.at(-1) }
  if (namedInPassing(text, own)) return []
  return datedMonths(text, own, true, true)
    .filter(isAsked)
    .map(({ year, month, at, end, dated, fromToday }) => ({
      ...{ year, month, at, end },
      dated: dated || fromToday,
    }))
}

/** 앞날의 생일 — '8월 3일에 태어날 아기'. */
const TO_BE_BORN = /^[^.?!\n]{0,14}(?:태어날|태어나요|태어난대|태어난다)|\bwill\s+be\s+born\b/i
/** 생일에 하는 일 — '생일인 6월 12일에 결혼해요', 'on my birthday, June 12'. */
const ON_THE_BIRTHDAY = /생일(?:날)?인\s*$|\bon\s+(?:my|our|his|her|their)\s+birthday\s*[,(]\s*$/i
/** 문장 앞쪽의 'born' — 'My mom was born in a small town near Busan on March 3, 1960'. */
const BORN_FAR =
  /(?:\b(?:born|birthday|b-?day|dob)\b|생일|생년월일|출생)(?:(?!\band\b)[^.?!,;]){0,60}$/i
/** 지난 날짜 바로 뒤의 시각이나 성별 — '1992-03-04 08:20 남자' 는 누군가의 출생이다. */
const BIRTH_DETAILS =
  /^[^.?!\n가-힣a-z]{0,8}(?:\d{1,2}\s*일\s*)?,?\s*(?:(?:오전|오후|새벽|아침|낮|저녁|밤)?\s*\d{1,2}\s*(?::\s*\d{2}|시)|남(?:자|성)?(?![가-힣]*친)|여(?:자|성)?(?![가-힣]*친)|(?:fe)?male\b)/i
const YEARS_SINCE_BIRTH = 3
/** 이 자리의 달이 누군가의 태어난 날인가 — 다른 사람의 생일은 이 사람의 때가 아니다. */
function saysBirth(text: string, m: DatedMonth, today: string): boolean {
  const [ty, tm] = today.split('-').map(Number)
  const before = text.slice(Math.max(0, m.at - 80), m.at)
  const after = text.slice(m.end)
  const ago = (ty - m.year) * 12 + tm - m.month
  if (TO_BE_BORN.test(after) || ON_THE_BIRTHDAY.test(before) || (m.dated && ago < 0)) return false
  if (BIRTH_BEFORE.test(before) || BIRTH_AFTER.test(after)) return true
  return ago > 12 * YEARS_SINCE_BIRTH && (BORN_FAR.test(before) || BIRTH_DETAILS.test(after))
}
/**
 * 글에 적힌 달 모두와 그 자리 — 묻는 달인지, 사정으로 나온 달인지, 말해 둔 지난 일인지 가리지 않는다(writtenTimes).
 * text 는 withoutBirthDates 와 timeWords 를 지난 것.
 */
export function writtenMonths(
  text: string,
  earlier: readonly TimeText[],
  opts: Pick<MonthOptions, 'birthYear' | 'today' | 'ages'> & {
    names?: ReadonlyArray<string | null | undefined>
  },
  year: YearReading = 'near'
): SaidMonth[] {
  const names = (opts.names ?? []).flatMap((n) => (n ?? '').toLowerCase().split(/[^a-z]+/))
  const focus = focusOf(earlier, { ...opts, names })
  const own = { ...opts, names, fallbackYear: focus.year, lastMonth: focus.months.at(-1) }
  return datedMonths(text, { ...own, written: year }, true, true).map(
    ({ year, month, at, end, dated, fromToday }) => ({
      ...{ year, month, at, end },
      dated: dated || fromToday,
    })
  )
}
/** 달에 붙은 해와 날 — 달만 지우면 'March 3, 1960' 의 1960 이 물은 해로 남는다. */
const YEAR_BEFORE = /(?:19|20)\d{2}\s*년\s*$/
const YEAR_AFTER = /^\s*(?:\d{1,2}(?:st|nd|rd|th)?\s*,?\s*)?(?:19|20)\d{2}(?!\d)/
/**
 * 태어난 날을 지운 글 — '친구는 1992-03-04 08:20 남자예요' 의 1992년 3월을 묻는 달로 읽지 않게(근거 구성만). 태어난 날이
 * 없으면 받은 글 그대로.
 */
export function withoutBirthDates(
  t: TimeText,
  opts: Pick<MonthOptions, 'birthYear' | 'today'>
): TimeText {
  const text = timeWords(t, Number(opts.today.slice(0, 4)))
  // 부모의 생일은 이 사람이 태어나기 전이다 — 한 사람의 일생 밖의 해는 걸러지므로 앞 백 년도 따로 본다.
  const births = [opts.birthYear, opts.birthYear - 100].flatMap((birthYear) =>
    datedMonths(text, { ...opts, birthYear, written: 'near' }, true, true).filter((m) =>
      saysBirth(text, m, opts.today)
    )
  )
  if (!births.length) return t
  const wholeDate = (m: DatedMonth) => ({
    at: m.at - (YEAR_BEFORE.exec(text.slice(0, m.at))?.[0].length ?? 0),
    end: m.end + (YEAR_AFTER.exec(text.slice(m.end))?.[0].length ?? 0),
  })
  const plain = births
    .map(wholeDate)
    .reduce((out, { at, end }) => out.slice(0, at) + ' '.repeat(end - at) + out.slice(end), text)
  return typeof t === 'string' ? plain : { ...t, text: plain }
}
/** '1955년에 태어나셨어요', '1960년 부산에서 태어난 어머니' — 누군가의 태어난 해는 물은 해가 아니다. */
const YEAR_OF_BIRTH = /^\d{4}\s*년[^.?!,\n]{0,14}태어(?:나[셨신]|났|난(?!다))/
/** 글에 적힌 한 해들 — 햇수로 센 해는 말한 그대로의 이름과 함께('10년 전'). '결혼하고 10년 뒤에 이혼했어요' 는 오늘에서 센 해가 아니다. */
export function writtenYears(
  text: string,
  thisYear: number
): Array<{ year: number; counted?: string }> {
  const counted = relativeYears(text).filter((r) => r.counted)
  return singleYears(text).flatMap(({ at, year, offset = 0 }) => {
    if (YEAR_OF_BIRTH.test(text.slice(at))) return []
    const spot = counted.find((r) => r.at === at)
    const later = offset > 0
    if (
      spot &&
      (!isFromToday(text.slice(0, at), later) || (later && isToldTime(text, at, spot.end)))
    )
      return []
    const name = spot && text.slice(spot.at, spot.end).trim().replace(/\s+/g, ' ')
    return [{ year: year ?? thisYear + offset, ...(name ? { counted: name } : {}) }]
  })
}

/** 앞 대화가 짚고 있는 때 — 이번 질문이 때를 새로 말하지 않을 때 이어지는 해와 달들. */
export function talkedTime(
  earlier: readonly TimeText[],
  opts: Pick<MonthOptions, 'birthYear' | 'today' | 'ages' | 'toldYears'> & {
    names?: ReadonlyArray<string | null | undefined>
  }
): { year?: number; months: NamedMonth[] } {
  const names = (opts.names ?? []).flatMap((n) => (n ?? '').toLowerCase().split(/[^a-z]+/))
  return focusOf(earlier, { ...opts, names })
}

/** 따로 선 '왜?' — 앞에서 지난 일을 말했을 때만 그 일을 묻는 말이다. */
const WHY_ALONE =
  /\bwhy(?:\s+(?:though|exactly|so(?:\s+[a-z]+)?))?$|\bhow\s+come$|^왜\s*(?:요|죠|일까요?|그랬\S*)?$/i
const TOLD_PAST = new RegExp(
  `${PAST_VERB.source}|\\b(?:sucked|failed|crashed|flopped|collapsed)\\b|[${KO_PAST_SYLLABLE}](?!으면)`,
  'i'
)
/** 'this year sucked. why?' — 지난 일을 말한 문장과 따로 선 '왜?'. */
const whyOfPast = (text: string, told: string): boolean =>
  TOLD_PAST.test(told) && text.split(/[.?!\n]/).some((s) => WHY_ALONE.test(s.trim()))
/**
 * 지난 일을 묻나 — '올해 왜 이렇게 힘들었어?', 'oct 3 was a nightmare. why?'. 그러면 지난 쪽의 줄이 답이다. 'only' 는
 * 앞날을 함께 묻지 않을 때('올해 왜 힘들었어? 3월엔 나아질까?' 는 둘 다 묻는다).
 */
export function asksOfPast(text: string): 'only' | 'too' | null {
  const all = text
    .split(/[.?!\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
  const past = all.some((s) => ASKS_PAST.test(s)) || whyOfPast(text, text)
  if (!past) return null
  return all.some((s) => ASKS_AHEAD.test(s) && !ASKS_PAST.test(s)) ? 'too' : 'only'
}

/** 이 자리의 때가 묻기 전에 말해 둔 지난 일인가 — 'We met at Christmas. Is he the one?'. */
export const isToldTime = (text: string, at: number, end: number): boolean =>
  isTold(text, at, end, false)

/** 이번 질문이 해나 나이를 스스로 말하나 — 말하면 앞 대화의 때를 잇지 않는다. */
export const namesYear = (text: string, opts: YearOptions): boolean =>
  mentionedYears(text, opts.birthYear, opts.currentYear, undefined, opts.ages).length > 0 ||
  singleYears(text).length > 0

// ─── 한 해를 통째로 묻는 말 ─────────────────────────────────────────────────────────────

/** 달을 견주어 묻는 말 — '월별로', '몇 월이', '어느 달', 'month by month', 'which month'. */
const ASKS_MONTHS =
  /월별|달별|달마다|다달이|한\s*달씩|몇\s*월|(?:어느|어떤|무슨|좋은|나쁜|힘든|조심할)\s*달(?![라력리랐])|\bmonth[\s-]+by[\s-]+month\b|\b(?:which|what|best|worst|good|bad|hard(?:est)?)\s+months?\b|\bby\s+month\b|\bmonths?\s+(?:ahead|to\s+(?:avoid|watch))\b/i
/** 한 해 전체를 묻는 말. 지나간 동안('1년 전', '한 지 1년이 됐어요')이나 길이('1년 더')는 아니다. */
const ASKS_WHOLE_YEAR =
  /(?<!지\s*)(?:한\s*해|일\s*년|(?<!\d)1년)(?!\s*(?:전|동안|째|간|반|넘|만에|정도|이상|내내|가\s*지|더|차|만\s*더|이?\s*(?:됐|된|되|돼|지났|지나|흘)))|12\s*개월|열두\s*달|상반기|하반기|\b(?:whole|entire|full|coming|rest\s+of\s+the)\s+year\b|\byear\s+ahead\b|\bnext\s+(?:12|twelve)\s+months\b/i
/** 만남과 결혼의 때 — 사랑의 해가 답한다. */
const LOVE_TIME = /결혼|연애|사랑|만나|만날|인연|\b(?:marr(?:y|ied|iage)|love|dat(?:e|ing)|meet)\b/i
/** 묻는 문장만 — 물음표가 하나도 없으면 글 전체. '올해 시험을 망쳤어요. 더 해도 될까요?'의 올해는 묻는 해가 아니다. */
export const askingPart = (text: string): string => {
  const asking = text.split(/(?<=[.!?。？！\n])\s+/).filter((s) => /[?？]/.test(s))
  return asking.length ? asking.join(' ') : text
}
/**
 * 이 글이 묻는 해 — 묻는 문장의 '올해'까지. 때를 고를 때 그 해 안에서만 고르는 곳이 읽는다(mustTell). last 는 바로 앞의
 * 질문이 짚은 해('그 다음 해는?').
 */
export function yearsAskedFor(text: string, opts: YearOptions & { last?: number }): number[] {
  const { birthYear, currentYear, ages, last } = opts
  const said = timeWords(text, currentYear)
  const now = askedRelativeYears(askingPart(said)).some((y) => y.offset === 0)
  const named = mentionedYears(said, birthYear, currentYear, last, ages)
  return [...new Set([...named, ...(now ? [currentYear] : [])])].sort((a, b) => a - b)
}
/** 나이 뒤에 이 말이 오면 그 나이가 되는 때다 — '37살에', '서른일곱 되면', '40세 전에'. */
const AGE_AS_TIME =
  /^\s*(?:때|에(?!요)|엔|쯤|즈음|경|무렵|까지|전|이전|안|부터|이후|후|넘|이?\s*되)/
/** 나이 뒤에 이 말이 오면 지금 나이를 알리는 말이다 — '24살인데', '36살 직장인'. */
const AGE_AS_FACT =
  /^\s*(?:인데|이고|이에요|예요|입니다|이야|이거든|여자|남자|직장인|학생|주부|백수|미혼|싱글)/
/**
 * 지금 몇 살인지 알리는 말을 지운 글 — '36살인데 언제 결혼해요?', "I'm 36 years old, when …". 나이를 말하고 묻는 사람에게
 * 올해 안에서만 때를 고르게 된다. 만 나이와 세는 나이 가운데 지금의 것이면 지운다. births = 이 상담의 사람들이 태어난 해.
 */
export function withoutAgeNow(
  text: string,
  births: readonly number[],
  currentYear: number
): string {
  const isNow = (age: number) => births.some((b) => Math.abs(currentYear - b - age) <= 1)
  const told = (whole: string, age: number, after: string) =>
    AGE_AS_FACT.test(after) || (isNow(age) && !AGE_AS_TIME.test(after)) ? ' ' : whole
  return text
    .replace(
      /(?:(?:올해|지금|현재|이제)\s*)?(?:만\s*)?(?<!\d)(\d{2})(?:\s*(?:살|세)(?![기대])|(?=\s*(?:인데|이고|이에요|입니다)))/g,
      (m: string, age: string, at: number) => told(m, Number(age), text.slice(at + m.length))
    )
    .replace(KO_AGE_WORD, (m: string, tens: string, ones: string | undefined, at: number) => {
      const unit = /^\s*살/.exec(text.slice(at + m.length))?.[0] ?? ''
      const age = koNumber(tens) + (ones ? koNumber(ones) : 0)
      return unit ? told(m, age, text.slice(at + m.length + unit.length)) : m
    })
    .replace(
      new RegExp(
        `(?<!\\b(?:when|until|till|before|after|once|by|at|turn|turning|hit|reach)\\s(?:i['’]?m\\s|i\\sam\\s|we['’]?re\\s)?)\\b(${EN_NUMBER})\\s*(?:years?\\s+old|yrs?\\s+old|y\\/?o)\\b`,
        'gi'
      ),
      (m: string, age: string) => told(m, enNumber(age), '')
    )
}
/** 올해가 이만큼도 남지 않았으면 다가올 열두 달로 본다. */
const YEAR_MIN_DAYS_LEFT = 90

/**
 * 이번 질문이 한 해를 통째로 묻나 — 그 해, 해를 짚지 않았으면 'ahead'(다가올 열두 달), 아니면 null. 해 하나를
 * 짚은 질문도 그 해를 묻는 것으로 본다. 달을 짚은 질문('3월은요?')은 그 달의 날이 답한다. whenToo 는 고른 때가
 * 없는 상담(점성만)에서 '언제가 좋아요?'도 다가올 열두 달로 답하게 한다.
 */
export function askedYearView(
  texts: readonly TimeText[],
  opts: MonthOptions & { whenToo?: boolean }
): number | 'ahead' | null {
  if (!texts.length) return null
  const thisYear = Number(opts.today.slice(0, 4))
  const said = askedOf(texts[0], thisYear).text
  const text = askingPart(said)
  const whole = ASKS_MONTHS.test(said) || ASKS_WHOLE_YEAR.test(text)
  const relative = askedRelativeYears(text).map((y) => thisYear + y.offset)
  const own = mentionedYears(text, opts.birthYear, thisYear, undefined, opts.ages)
  const named = [...new Set([...own, ...relative])]
  const ahead = named.filter((y) => y >= thisYear)
  if (named.length && !ahead.length) return null
  const monthNamed = mentionedMonths(text, opts).length > 0
  if (!whole && (named.length !== 1 || monthNamed)) {
    const when = !!opts.whenToo && !named.length && !monthNamed
    return when && ASKS_WHEN.test(text) && !LOVE_TIME.test(text) ? 'ahead' : null
  }
  const asked =
    ahead[0] ??
    pickDetailYears(texts, {
      birthYear: opts.birthYear,
      currentYear: thisYear,
      ages: opts.ages,
      isCovered: (y) => y < thisYear,
    })[0]
  const daysLeft = (Date.UTC(thisYear, 11, 31) - Date.parse(`${opts.today}T00:00:00Z`)) / 86_400_000
  if (asked === undefined || (asked === thisYear && daysLeft < YEAR_MIN_DAYS_LEFT)) return 'ahead'
  return asked
}
