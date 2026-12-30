/**
 * 무엇을 묻는 질문인가 — 상담 메모(mustTell)의 종류를 낱말로 고른다. 위에서부터 처음 맞는 것이 이긴다. 아무것도 안
 * 맞으면 짧은 메모는 null 이고 메모가 없다. 긴 메모(long)는 읽지 못한 질문에도 두루의 목록을 준다(looseAsk): 이어 묻는
 * 말이면 앞 질문의 이야기를, 두 사람이면 두 사람의 이야기를 잇는다. 순수: 시계도 모델도 없다.
 *
 * 때만 묻는 이어 묻기('그럼 언제가 좋아?', 'And 2028?')는 앞 질문의 종류를 잇는다. 앞 질문들은 지금 온 대화에서 다시
 * 읽는다 — 저장하는 것은 없다. 메모가 없어야 하는 질문은 notOurs.ts, 남의 일은 whose.ts 가 가린다.
 */
import { askedSpan, type DayRange } from '@/lib/destiny/askedSpan'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import {
  ASKS_PAST,
  ASKS_WHEN,
  askingPart,
  mentionedMonths,
  withoutAgeNow,
  YEARS_FROM_LAST,
  yearsAskedFor,
  type AgePeople,
} from '@/lib/destiny/lifeYearQuery'
import { askedIn } from '@/lib/destiny/mustTell/asking'
import { askedLimit, withoutLimit } from '@/lib/destiny/mustTell/limits'
import {
  ACHES,
  ALL_OF_IT,
  BORN,
  DRIFTING,
  FAR_AHEAD,
  FORTUNE,
  FRIENDS,
  FUTURE_SPOUSE,
  MORE,
  HARD_WHEN,
  MET_AT,
  MORE_WHEN,
  NEAR_MORE,
  newYearIn,
  re,
  START,
  WEAK_SIDES,
  WED_AGAIN,
} from '@/lib/destiny/mustTell/moreWords'
import {
  asksBeside,
  asksNothing,
  asksOfChildren,
  cheers,
  isUnwell,
  isViolent,
  notOurs,
} from '@/lib/destiny/mustTell/notOurs'
import { HE_OR_SHE, tellsOfChild, whose, type Whose } from '@/lib/destiny/mustTell/whose'

export type TellKind =
  | 'whole'
  | 'general'
  | 'who'
  | 'couple'
  | 'quarrel'
  | 'wedding'
  | 'money'
  | 'work'
  | 'love'
  | 'health'
  | 'year'
  | 'moving'
  | 'family'
  | 'study'

export interface TellAsk {
  kind: TellKind
  /** 질문이 짚은 해 — 때는 이 해들 안에서만 고른다. 없으면 앞으로 세 해. */
  years: number[]
  /** 때를 묻는가 — 그때만 날짜를 적는다. */
  when: boolean
  /** 때를 고르지 않는 질문인가 — 이미 결혼한 사람의 결혼, 두 사람의 이사나 돈의 때, 투자, 오늘이나 이번 달. */
  noTimes?: boolean
  /** 긴 메모: 함께 물은 다른 주제 — '가게를 열어도 될까요? 대출도 받아야 해요.' */
  also?: SoloTopic | 'who'
  /** 긴 메모: 지금 벌어진 일을 묻나 — 다음 두세 달이 그 질문의 답이다. */
  now?: true
  /** 긴 메모: 며칠 안에 할 작은 일을 묻나 — 답장, 전화, 사과, 물어보기. */
  small?: true
  /** 긴 메모: 가게를 여는 일인가 — 손님 이야기도 답이다. */
  shop?: true
  /** 긴 메모: 계약할 자리가 있는 일인가 — 가게와 사무실, 이사, 두 사람이 함께 살 집. */
  place?: true
  /** 긴 메모: 세 해보다 먼 때도 답인가 — 인생 전체, '언제부터 좀 편해질까요?'. */
  later?: true
  /** 긴 메모, 두 사람: 둘 사이 말고 무엇을 묻나 — 그 이야기가 먼저이고, 때도 그 일의 때다. */
  about?: CoupleTopic
  /** 긴 메모, 두 사람: 둘의 인생 전체나 앞날을 묻나. */
  whole?: true
  /** 긴 메모: 한 해 안의 언제까지('next 6 months', '내년 상반기'). only 면 때를 그 안에서만 고른다. */
  within?: DayRange & { only?: true }
  /** 긴 메모: 어느 달이나 철의 운세인가 — 그달의 줄이 답이고 다른 때는 고르지 않는다. */
  month?: true
  /** 긴 메모: 좋은 때가 아니라 힘든 때를 묻나 — 조심할 때가 먼저 온다. */
  hard?: true
  /** 긴 메모, 한 사람: 질문이 부른 사람이나 말 — 그 이야기 한 줄이 더 붙는다. */
  named?: readonly Named[]
}
/** 일터의 사람들, 말이 통하는지, 부모, 형제. */
export type Named = 'people' | 'talk' | 'parents' | 'siblings'
/** 한 사람 질문의 주제. */
export type SoloTopic = Exclude<
  TellKind,
  'whole' | 'general' | 'who' | 'couple' | 'quarrel' | 'year'
>
/** 두 사람이 함께 묻는 생활의 주제. */
export type CoupleTopic = 'moving' | 'work' | 'money' | 'study' | 'family'

/** '상사랑'·'의사랑'은 사랑이 아니다 — 앞이 한글이면 이 글자들만. */
const LOVED = `(?:${START}|(?<=[첫짝옛참찐내를을은는도]))사랑(?!니|방)`

/** 이미 한 결혼과 끝난 사이 — 결혼할 때를 묻는 말이 아니다. */
const MARRIED = re(
  '(?<!(?:다|모두|전부|벌써|친구[가-힣]{0,2}|동생[은이도]?)\\s*)결혼\\s*(?:생활|한\\s*(?:지|거|게|걸|것)|\\d+\\s*년|했[는고지어])|이혼|별거|남편(?!감|\\s*복|이\\s*될)|아내(?!감|가\\s*될)|와이프',
  "\\b(?:(?<!future\\s)(?:husband|wife)|divorc\\w*|separated|married\\s+(?:for|since|life)|(?:my|our)\\s+marriage|(?:i['’]m|i\\s+am|been|got)\\s+married)\\b"
)
const WEDDING = re(
  '결혼|혼인|배우자|신랑감|신붓감|남편(?:감|\\s*복)|아내감|상견례|청혼|프러포즈|프로포즈|시집\\s*(?:갈|가|을\\s*갈)|장가\\s*(?:갈|가|를\\s*갈)',
  '\\b(?:marry|marriage|married|weddings?|spouse|future\\s+(?:husband|wife)|propos(?:e|al)|engaged)\\b'
)
const LOVE = re(
  `연애|${LOVED}|남친|여친|(?:남자|여자)\\s?친구|애인|${START}썸(?!네일|머)|${START}인연|고백|소개팅|재회|솔로|내\\s?짝(?!수|꿍)|이상형|좋아하는\\s*사람|${START}(?:날|나를|저를)\\s*(?:좋아|사랑)(?:하|해|할)|(?:다시|새로?운?)\\s*(?:누구|누군가|사람)[을를]?\\s*만나|(?:어떤|좋은)\\s*사람[을이과]?(?:랑)?\\s*(?:을\\s*)?(?:만나|맞|어울)`,
  '\\b(?:love\\s+life|in\\s+love|(?:find|true|about|my|for|with|real|new)\\s+love|love\\s+me|loves?\\s+(?:him|her)|romance|romantic|dating|date\\s+(?:someone|somebody|again|anyone|him|her)|boyfriend|girlfriend|crush|soul\\s?mates?|relationships?|(?:meet|find)\\s+(?:someone|somebody|anyone|my\\s+(?:person|match|partner)|the\\s+(?:one|right)|a\\s+(?:guy|man|woman|girl|partner|good))|(?<!business\\s)partner(?!ship)|get\\s+back\\s+together|my\\s+ex|(?:does|did|will|is)\\s+(?:he|she)\\s+(?:(?:still|really|ever|even)\\s+)?(?:like|love|miss|want|into|call|text|come\\s+back)|stay\\s+single|still\\s+single)\\b',
  '^\\s*love\\s*[?.!]*\\s*$'
)
const MONEY = re(
  `(?:${START}|큰|목|내|종잣|쌈짓)돈(?!독|까스|가스|암|키호테)|재물|재산|재테크|${START}수입(?!차|품|산|식|맥|사)|월급|연봉|${START}부자(?!연|재)|투자|주식|코인|${START}빚|대출|저축|로또|복권`,
  "\\b(?:money|income|salary|rich(?!\\s+in\\b)|wealthy?|financ\\w*|debts?|savings|invest(?:ing|ments?)?|afford|(?:a|pay)\\s+raise|paychecks?|(?:i['’]m|i\\s+am|always|so|be)\\s+broke|lottery)\\b"
)
const WORK = re(
  `직장|직업|이직|취업|취직|사업|창업|승진|커리어|${START}회사|퇴사|퇴직|일자리|적성|${START}진로|동업|개업|${START}가게[를]?\\s*(?:열|차|내|해)|${START}일을?\\s*(?:그만|때려|관두|바꾸|옮)|무슨\\s*일을?\\s*(?:하|해|할)|부서|상사|면접|프리랜서|부업|유튜브\\s*(?:시작|하|해)`,
  '\\b(?:jobs?|careers?|promot(?:ion|ed)|workplace|(?:at|my|new|of|change|for)\\s+work(?!\\s*(?:out|ing))|what\\s+(?:kind\\s+of\\s+|sort\\s+of\\s+)?work|business(?!\\s+days?)|quit(?!\\s+(?:smok|drink|vap))|quitting(?!\\s+(?:smok|drink|vap))|my\\s+boss|cowork\\w*|start(?:ing)?\\s+a\\s+company|laid\\s+off|fired|hired|interview|resign|freelanc\\w*|side\\s+hustle)\\b'
)
const STUDY = re(
  `${START}공부|${START}시험(?!관|\\s*삼아)|합격|자격증|수능|입시|학업|${START}유학|전공|고시|편입|대학원|대학교?에?\\s*(?:갈|가|붙|합격)`,
  "\\b(?:stud(?:y|ies|ying)|exams?|(?:grad(?:uate)?|law|med(?:ical)?)\\s+school|college|university|the\\s+bar|pass\\s+(?:my|the|this)\\s+(?:test|bar)|(?:good|my|better)\\s+grades|master['’]?s|phd|back\\s+to\\s+school)\\b"
)
const HEALTH = re(
  `건강|피곤|피로(?!연)|체력|지치|지쳐|지친|번아웃|불면|수면|[늦낮꿀]잠|${START}잠(?:[을이도은못들]|\\s*(?:잘|안|못|자|버릇)|만\\s*(?:자|잤|잘)|$)|${START}몸(?!값|담|소\\s|매|집이\\s*작)|${START}운동|다이어트|휴식|쉬는\\s*(?:법|날|게|시간)|스트레스`,
  '\\b(?:health\\w*|sleep\\w*|tired(?!\\s+of)|exhaust(?:ed|ing|ion)|insomnia|burn(?:ed|t)?[\\s-]?out|fatigue|exercis\\w*|stress(?:ed)?|(?:get|need|more)\\s+rest)\\b'
)
const MOVING = re(
  `${START}이사(?=\\s*(?:가|갈|간|를|을|하|할|해|한|는|날|운|시기|방향|도|철|$|[?.!,])|\\s(?!님|자리|직|들))|${START}이민|집을?\\s*(?:옮|사(?:도|야|는|면|고|려)|살\\s*(?:때|수|까)|구하)|전세|월세|내\\s?집|(?:해외|외국)(?:에서|로|에)\\s*(?:살|나가|가)|독립(?=하|할|해)|귀촌|귀농`,
  '\\b(?:moving(?!\\s+(?:on|forward|fast|slow\\w*|too|in\\s+the|past)\\b)|move\\s+(?:house|home|out|away|abroad|overseas|cit(?:y|ies)|across|to\\s+(?:an?\\s+|the\\s+)?(?:new|another|different|city|[A-Z]))|relocat\\w*|immigrat\\w*|(?:buy(?:ing)?|find(?:ing)?)\\s+(?:a|my|our)\\s+(?:first\\s+)?(?:house|home|condo|apartment|place)|new\\s+(?:house|apartment|city))\\b'
)
const FAMILY = re(
  `가족|${START}부모|엄마|아빠|어머니|아버지|${START}형제|자매|남매|${START}자식|${START}자녀|${START}아이(?=[를가는들랑도에와한의\\s,?]|$)|${START}(?:딸|아들)(?=[이을은과의도]|\\s|하고|$|[?,])|시댁|시부모|처가|장모|장인어른|육아|친정|${START}(?:동생|언니|누나)`,
  '\\b(?:famil(?:y|ies)|parents?|mom|mum|mother|dad|father|brothers?|sisters?|siblings?|sons?|daughters?|kids?|children|my\\s+child|in-laws?)\\b'
)
const OTHER_PERSON =
  /(?:그|이|저)\s?(?:사람|남자|여자|분|친구)[은이도]?\s*(?:어떤|무슨|뭐)|(?:걔|얘|쟤)[은는]?\s*(?:어떤|무슨|뭐)|\b(?:his|her|their)\s+personality\b/i
const WHO = re(
  `(?:어떤|뭐\\s?하는|무슨|어떠한)\\s*사람|성격|성향|기질|나는?\\s*(?:대체\\s*|도대체\\s*)?누구|내가\\s*(?:뭘|뭐를?|무엇을)\\s*잘|내가\\s*누구|(?:나|저)에\\s*대해|(?:내|제|나의|저의)\\s*(?:장점|단점|강점|약점|매력|재능|본모습)|타고난`,
  '\\b(?:who\\s+am\\s+i|what\\s+(?:kind|sort|type)\\s+of\\s+person|personality|my\\s+(?:strengths?|weakness(?:es)?|talents?|gifts?|character|purpose)|what\\s+am\\s+i\\s+(?:like|good\\s+at)|(?:tell\\s+me(?:\\s+(?:something|more|a\\s+(?:bit|little)))?|know|learn|what\\s+(?:do\\s+you\\s+see|does\\s+(?:it|my\\s+chart)\\s+say))\\s+about\\s+(?:me|myself))\\b'
)
/** 무엇을 잘하는 사람인지 묻나 — 일이나 돈과 함께 묻는 때가 많다. */
const STRENGTHS = re(
  '(?:내|제)가\\s*(?:(?:제일|가장)\\s*)?잘하는(?!\\s*(?:걸까|건가|건지|거))|(?:(?:내|제)가|나는|저는)\\s*(?:뭘|뭐를?|무엇을)\\s*(?:(?:제일|가장)\\s*)?잘|(?:내|제|나의|저의)\\s*(?:장점|강점)|재능|소질|적성',
  "\\b(?:(?:am\\s+i|(?:what|things?|something)\\s+i(?:['’]m|\\s+am))\\s+(?:(?:actually|really|truly|naturally|most)\\s+)?(?:good|best)\\s+at|my\\s+(?:(?:real|natural|best|biggest|greatest|true|top)\\s+)?(?:strengths?|talents?|gifts?))\\b"
)
/** 친구 사이와 고칠 점까지 — 긴 메모만 읽는다. */
const WHO_MORE = re(STRENGTHS.source, FRIENDS.source, WEAK_SIDES.source)
const FRIEND = /(?<!(?:남자|여자)\s?)친구|(?<!\b(?:boy|girl))friends?\b/i
const WHOLE = re(
  `${START}사주|팔자|운세|차트|풀이|총평|전체적?으?로?\\s*(?:봐|어때|풀|설명|알려)|(?:^|좀\\s*|한번\\s*)봐\\s?(?:줘|주세요|줄래|주실)|${START}(?:내|제)\\s*(?:인생|앞날|미래)(?=[이은을]?\\s*(?:언제|어떻|어때|어떨|풀))|${START}(?:내|제)\\s*운(?=[이은을도]|\\s|$|\\?)`,
  '\\b(?:my\\s+(?:full\\s+|whole\\s+|birth\\s+|natal\\s+)?(?:reading|charts?|saju|horoscope|fortune|future|life\\s+path)|(?:a|full|general|whole|complete|quick)\\s+reading|read\\s+me\\b|(?:do|happens?|going)\\s+(?:with|in|on\\s+in)\\s+my\\s+life|reading\\s+(?:for\\s+me|please)|saju|horoscope|(?:birth|natal)\\s+chart|overview)\\b'
)

/** 긴 메모는 '인생 전체'를 달리 말한 것도 알아듣는다 — 'Tell me about my whole life', '평생 풀이'. */
const WHOLE_LONG = re(
  WHOLE.source,
  FAR_AHEAD.source,
  '(?:인생|일생|평생)\\s*(?:전체|전부|전반|이야기|풀이)|종합\\s*(?:풀이|해석)',
  '\\b(?:(?:about|read)\\s+my\\s+(?:whole\\s+|entire\\s+)?life(?!\\s*(?:style|insurance|partner))|my\\s+(?:whole|entire)\\s+life)\\b'
)

/** 한 사람의 종류 — 위에서부터. */
const SOLO: ReadonlyArray<readonly [SoloTopic, RegExp]> = [
  ['wedding', WEDDING],
  ['love', LOVE],
  ['money', MONEY],
  ['work', WORK],
  ['study', STUDY],
  ['health', HEALTH],
  ['moving', MOVING],
  ['family', FAMILY],
]
/** 긴 메모는 흔히 치는 다른 말도 알아듣는다(moreWords.ts). */
const SOLO_LONG = SOLO.map(([kind, words]): readonly [SoloTopic, RegExp] => [
  kind,
  re(words.source, ...(MORE[kind] ?? [])),
])
const LONG = Object.fromEntries(SOLO_LONG) as Readonly<Record<SoloTopic, RegExp>>

/** 두 사람 사이를 묻는 말. */
const PAIR = re(
  `궁합|결혼|${START}우리(?!나라|\\s*(?:회사|엄마|아빠|부모|집안|동네|팀|아이|아들|딸|애[는가들]|강아지|고양이))|둘이|둘은|둘\\s*다|두\\s?사람|${START}서로|${START}사이(?!즈|트|다|버|클|에\\s*끼|공)|잘\\s?맞|안\\s?맞|잘\\s?살|${LOVED}|싸우|싸워|싸움|싸웠|다투|다퉈|다툼|헤어|이별|재회|권태|남친|여친|남자\\s?친구|여자\\s?친구|애인|남편|아내|상대|걔|천생연분|${START}인연|화해|서운|그\\s?사람|${START}동거|연락(?!처)|${START}같이\\s|누가\\s*더\\s*(?:좋|사랑)|오래\\s?(?:갈|가[나는요지?]|만날|함께)`,
  '\\b(?:(?:it|this|things)\\s+(?:ever\\s+|really\\s+)?(?:last(?=\\s*(?:$|[?.!,]|long|forever|between))|work(?:ing)?\\s+out)|we|us|our|ours|together|each\\s+other|both\\s+of\\s+us|between\\s+us|compatib\\w*|(?:he|she|they)\\s+(?:still\\s+|really\\s+)?loves?|love\\s+(?:me|him|her|them)|in\\s+love|relationship|marry|married|marriage|wedding|break(?:ing)?\\s+up|broke\\s+up|with\\s+(?:him|her)|who\\s+(?:loves?|likes?)|(?:does|is|will|why\\s+(?:is|does)|should\\s+i\\s+\\w+)\\s+(?:he|she|him|her|they|them)|my\\s+(?:boyfriend|girlfriend|partner|husband|wife|ex))\\b'
)

/** 긴 메모는 두 사람을 부르는 말도, 둘의 앞날을 통째로 묻는 말도 더 알아듣는다. */
const PAIR_LONG = re(PAIR.source, `${START}저희|${START}둘(?:의|이서|만|한테)|와이프|배우자`)
const LIFE_TOGETHER = re(
  `(?:인생|삶)[을은이의]?\\s*(?:전체|전부|전반)|평생|일생|앞날|미래|앞으로(?=\\s*(?:어떻|어때|어떨|계속|쭉|잘|괜찮))|오래오래`,
  '\\b(?:our\\s+(?:whole\\s+|entire\\s+)?(?:lives|life|future)(?!\\s*(?:style|insurance))|the\\s+future\\s+(?:hold|look|be)|(?:whole|entire|rest\\s+of\\s+(?:our|my))\\s+(?:lives|life)|the\\s+long\\s+(?:run|term)|long[\\s-]term|grow(?:ing)?\\s+old|for\\s+life|lifetime)\\b'
)

/** 결혼식 — 달을 말하면 그 결혼식의 때를 묻는다. */
const CEREMONY = /결혼식|예식|식을?\s*(?:올[리릴려]|하)|\b(?:wedding|ceremony|get\s+married)\b/i

/** 두 사람이 왜 싸우나. 잘 맞는지도 함께 물으면 두 사람 이야기 전부다. */
const QUARREL = re(
  '싸[우워움웠운울]|다투|다퉈|다툼|부딪|삐걱|화해|서운',
  '\\b(?:fight(?:s|ing)?|fought|argu(?:e|es|ed|ing|ments?)|quarrel\\w*|bicker\\w*|clash\\w*|conflicts?|disagree\\w*|make\\s+up(?!\\s+my))\\b'
)
/** 긴 메모는 '다퉜어요'도, 흔히 잘못 치는 '싸웟'도 알아듣는다. */
const QUARREL_LONG = re(QUARREL.source, '다퉜|싸웟|티격태격')
const FITS = re(
  '잘\\s?맞|궁합|어울',
  '\\b(?:fit|match|compatib\\w*|good\\s+(?:together|for\\s+each))\\b'
)

const DAY_WORDS =
  /시기|시점|날짜|며칠|날을?\s*(?:잡|골라|고르|정)|\b(?:which|what)\s+(?:days?|dates?)\b|\btiming\b/i
/** 묻는 날이 아니라 지난 날수 — '며칠 전에', '며칠째'. */
const DAYS_AGO = /며칠\s*(?:전|째|동안|내내)/g
const asksWhen = (text: string) => ASKS_WHEN.test(text) || DAY_WORDS.test(text)

/** 때와 이어 주는 말을 다 지우면 아무것도 남지 않는가 — '그럼 언제 하는 게 제일 좋아?', 'So when is the best time?'. */
const TIME_ONLY = new RegExp(
  [
    '(?:19|20|21)\\d{2}\\s*년?|\\d{1,2}\\s*(?:월|년|살|세)|올해|내년|내후년|후년|작년|재작년|금년|상반기|하반기|봄|여름|가을|겨울',
    '언제쯤?|(?:다음|이번)|어느|몇|무슨|시기|시점|날짜|며칠|때|달|해|년|월|날|계절',
    '그럼|그러면|그래서|그렇다면|그건|그거|그게|그리고|근데|혹시|만약|정확히|구체적으로|대략|제일|가장|더|좀|다시|안에|정도|쯤',
    '하는|하면|하기|한다면|할|해야|하는게|움직이|시작하|말하|바꾸|옮기|기다리|피하|잡|골라|고르|알려|추천|말해|보여',
    '좋을까요?|좋아요?|좋을지|좋은|좋|괜찮(?:을까요?|아요?|나요?)|나아요?|나을까요?|나은|나을|괜찮|어때요?|어떨까요?|어떤가요|어때|될까요?|되나요?|돼요?|있을까요?|있어요?|일까요?|예요|이에요|인가요|인지',
    '줘요?|주세요|줄래요?|거야|건가요?|것|게|거|수|지금|나는|저는|나|저',
    '부터|까지|에는|에선?|엔|쯤|즈음|초|말|중순|이면|이라면|라면|후에?|뒤에?|전에?|은|는|이|가|을|를|도|로|으로|의|와|과|요|야|면|고|한|지|서',
    "\\b(?:then|so|and|but|ok(?:ay)?|tho(?:ugh)?|pls|plz|please|now|what|which|when|how|about|exactly|roughly|is|are|was|will|would|should|could|can|be|do|does|it|that|this|i|the|a|an|for|me|to|of|in|on|at|by|or|if|you|think|say|tell|give|pick|name|more|most|really|best|good|better|right|great|time|times|timing|year|years|month|months|day|days|date|dates|season|seasons|soon|happen|start|wait|make|move|act|go|next|last|coming|later|before|after|instead|spring|summer|fall|autumn|winter|january|february|march|april|may|june|july|august|september|october|november|december)\\b(?:['’]s)?",
  ].join('|'),
  'gi'
)
const onlyTime = (text: string) => !text.replace(TIME_ONLY, '').replace(/[^\p{L}\p{N}]/gu, '')

/** 며칠이나 한 달 — 앞으로 세 해의 때는 답이 아니다. */
const NEAR =
  /오늘|내일|모레|(?:이번|다음)\s*(?:주|달)|\b(?:today|tonight|tomorrow|(?:this|next)\s+(?:week|weekend|month))\b/i
const NEAR_LONG = re(NEAR.source, NEAR_MORE.source)
/** 요 며칠의 일이거나 지금 할지 묻는 말 — 긴 메모만 읽는다. */
const JUST_NOW =
  /(?:어제|그저께|엊그제|엊저녁|어젯밤|방금|아까)|(?:지난|저번)\s*(?:주|달)|며칠\s*(?:전|째)|\b(?:yesterday|last\s+(?:night|week|weekend|month)|(?:a\s+few|two|three|couple\s+(?:of\s+)?)\s*days\s+ago|now\s+or\s+(?:later|wait|never)|(?:right|just)\s+now)\b/i
/** 지금 가진 것을 부르는 말 — '지금 남자친구', '지금 다니는 회사'. '지금 집 사도 될까요?' 의 지금은 때다. */
const MINE_NOW =
  '\\s*(?:다니|만나|사귀|사는\\s|하는\\s*일|하고\\s*있|(?:남|여)(?:자\\s?친구|친)|남편|아내|애인|사람|파트너|학교|부서|팀|상사|(?:회사|직장|직업|일자리|집|동네|가게)(?![을를은도]?\\s*(?:구|찾|사[도야고면려는]|살|알아|계약|차|열)))'
/** 지금이 그때인지 묻는 말 — '지금이 이직할 때인가요?', 'Is now a good time to move?'. '언제'가 아니라 요 두세 달을 묻는다. */
const IS_IT_NOW =
  /지금이\s*(?:딱\s*)?(?:적기|(?:좋은|맞는|적절한|(?:[^\s.?!]{1,8}\s+)?[^\s.?!]{0,6}[할갈살볼쉴꿀길릴열])\s*(?:때|시기|타이밍))|\b(?:is|would)\s+(?:right\s+)?now\s+(?:be\s+)?(?:really\s+)?(?:an?|the|my)\s+(?:[a-z]+\s+)?(?:time|moment)\b/i
/** 요즘의 형편 — 언제인지 묻는 말('지금 스물아홉인데 언제 결혼할까요?')에서는 배경일 뿐이다. */
const THESE_DAYS = re(
  `${START}지금(?!까지|부터|껏|${MINE_NOW})|요즘|요새|최근`,
  '\\b(?:these\\s+days|lately|recently|currently(?!\\s+(?:an?|work\\w*|employed|dating|seeing|in|with|living|married|single|engaged|studying|doing)\\b)|at\\s+the\\s+moment)\\b|(?<!,\\s)\\bnow\\s*(?:[?.!]|$)',
  IS_IT_NOW.source
)
/** 할지 말지를 묻나 — '요즘 이직 생각이 있어요. 해도 될까요?'. 답은 좋은 철이라 요즘은 사정일 뿐이다. */
const DECIDES =
  /도\s*(?:돼|되|될|괜찮|좋)|[갈둘꿀길살할볼열릴날만쉴]까(?:요|[\s?.!]|$)|\bshould\s+(?:i|we)\b/i
const HOW_TO = /어떻|어떡|왜|뭘|뭐|무엇|\b(?:what|how|why)\b/i
/** 한 달 앞뒤의 일 — 묻게 된 사정일 뿐, 며칠 안의 일이 아니다. */
const MONTH_AWAY = /(?:이번|다음|지난|저번)\s*달|한\s*달|\b(?:this|next|last|a)\s+month\b/gi
const MONTH_PAST = /(?:지난|저번)\s*달|한\s*달\s*전|\blast\s+month\b|\ba\s+month\s+ago\b/gi
/** 시험이나 면접의 결과를 묻나 — 그 시험이 있는 달이나 요 두세 달이 답이다. */
const RESULT =
  /합격|붙[을었]|결과|[될되]까요?\s*[?.!]*$|\b(?:pass|results?|get\s+(?:it|in|the\s+(?:job|offer|part))|do\s+(?:well|ok|okay|good))\b/i
const TEST =
  /시험|면접|고시|수능|오디션|입시|\b(?:exams?|tests?|interview\w*|finals|auditions?|midterms?)\b/i
/** 손님이 찾아오는 일을 여나 — 긴 메모만 읽는다. */
const SHOP = re(
  `${START}(?:가게|[카까]페|식당|매장|점포|장사|공방|학원|미용실|쇼핑몰)|창업|개업|매출|손님`,
  '\\b(?:shop|store|cafe|café|restaurant|bakery|salon|studio|food\\s+truck|start(?:ing)?\\s+(?:a|my)\\s+(?:own\\s+|small\\s+)?business)(?![a-z])'
)
/** 빌리는 자리 — 긴 메모만 읽는다. */
const PREMISES = re(
  '임대|상가|권리금|사무실[을를]?\\s*(?:얻|구하|구해|내[고도려면]|차리|계약)',
  '\\b(?:leas(?:e|ing)|storefront|office\\s+space|rent(?:ing)?\\s+(?:an?\\s+|the\\s+)?(?:office|space|shop|place))\\b'
)
/** 두 사람이 함께 살 집 — 긴 메모만 읽는다. */
const ONE_HOME = re(
  '(?<!집을?\\s*)(?:같이|함께)\\s*(?:살(?!면서|다가)|사는\\s*(?:거|것|게|건))|동거|살림[을]?\\s*합|신혼\\s?집|합가',
  '\\b(?:mov(?:e|ing)\\s+in|liv(?:e|ing)\\s+together)\\b'
)
/** 며칠 안에 할 작은 일 — '답장할까요?', 'Should I answer?', 'a good time to text him'. 긴 메모만 읽는다. */
const REACH_OUT =
  '(?:answer|reply|respond|text|call|message|dm|write|send\\s+(?:him|her|them|(?:(?:my|this|that|an?|the)\\s+)?(?:crush|ex|guy|girl|boyfriend|girlfriend))\\s+(?:an?\\s+|the\\s+|my\\s+)?(?:message|text|dm|letter|note)|hit\\s+(?:him|her|them)\\s+up|apologi[sz]e|reach\\s+out|ask|tell|say|invite|talk\\s+to|confess|contact|make\\s+(?:a|the\\s+first)\\s+move)'
const SMALL_STEP = re(
  `답장|답을?\\s*(?:해|할|보내|줘|줄)|연락(?!처)|전화|문자|카톡|메시지|디엠|${START}톡(?=[을를도은]?\\s*(?:(?:먼저|좀|한번)\\s*)*(?:보내|보낼|할|해|하|넣|남[기길]|날리|줄|줘|주|와|올|오))`,
  '사과(?=[를할하해]|\\s*(?:해|할|하))|미안하다|(?:말|얘기|이야기)[을를]?\\s*(?:걸|꺼내|해\\s*(?:볼|도)|할까)|물어\\s*(?:볼|봐)|고백|만나자고|올려\\s*(?:달라|주)|협상',
  `\\b(?:(?:should|can|do|could)\\s+i\\s+(?:just\\s+|even\\s+|still\\s+)?${REACH_OUT}|(?:time|day|moment|want|going|like|trying|wait|ok(?:ay)?|fine|wise|smart|weird|idea|better)\\s+to\\s+${REACH_OUT}(?!\\s+off)|(?:text|call|write|message)\\s+(?:him|her|them)?\\s*back|say(?:ing)?\\s+sorry)\\b`
)
const OTHER_ONE = '(?:he|she|they|him|her|(?:boy|girl)friend|crush|bf|gf|partner|ex)'
const WILL = '(?:(?:will|is|ever|even|finally|actually|really|just|going|gonna|to)\\s+){0,4}'
/** 그 사람이 할 큰일 — '걔는 언제 고백할까요?', 'When will he ask me out?'. 내가 할 작은 일이 아니라 앞으로의 철에 있다. */
const THEIR_MOVE = re(
  '고백[을를]?\\s*(?:받|해\\s?(?:줄|주|올|오))',
  `(?:걔|쟤|그\\s?(?:사람|애|분|남자|여자)|${START}(?:상대|남자|여자|오빠|누나|언니|형|썸[남녀])(?:분|쪽|애)?)[가이은는도]?\\s*(?:(?:나|저|날|절)(?:한테|에게|를)?\\s*)?(?:(?:언제쯤?|먼저|나|저|나한테|저한테)\\s*){0,3}고백`,
  `\\b${OTHER_ONE}\\s+${WILL}(?:ask\\s+(?:me|us)|propose|confess|tell\\s+me|say\\s+(?:it|he|she|i\\s+love)|make\\s+(?:a|the\\s+first|his|her)\\s+move)\\b`
)
/** 그 사람의 연락 — 'When will he text me?' 는 '언제 연락 올까요?' 와 같은 말이다. */
const THEIR_WORD = new RegExp(
  `\\b${OTHER_ONE}\\s+${WILL}(?:text|call|message|dm|repl(?:y|ies)|respond|answer|write|reach\\s+out|get\\s+back\\s+to|contact)(?:\\s+(?:me|us|back|to\\s+me|first|again|soon)\\b|\\s*(?:[?.!]|$))|\\bhear\\s+(?:back\\s+|anything\\s+)?from\\s+(?:him|her|them)\\b`,
  'i'
)
/** 하려는 일이라고 앞에서 말했나 — '내일 고백하려고 해요. 괜찮을까요?'. 온 전화를 말한 것은 아니다. */
const MEANS_TO =
  /(?:하|보내|걸|꺼내|말하|만나)(?:려고|려는|려\s*하|고\s*싶)|[할낼걸]까\s*(?:해|하|생각)|\b(?:want|going|like|trying|planning)\s+to\b/i
/** 마음에 둔 사람에게 하는 작은 일 — 다른 이야기가 없으면 사랑 이야기다. */
const TO_SOMEONE = re(
  `연락(?!처)|답장|카톡|문자|디엠|${START}톡(?=[을를도이]?\\s)|만나자고`,
  '\\b(?:text|call|message|dm|write|send|tell|ask|answer|see)\\s+(?:to\\s+)?(?:him|her)\\b',
  THEIR_WORD.source,
  THEIR_MOVE.source
)
/** 헤어진 사람과 다시 만날까 — 그 답은 요 며칠이 아니라 앞으로의 철에 있다. */
const REUNION =
  /재회|재결합|다시\s*(?:만[나날]|사귀|시작|잘\s*[되될해]|합)|돌아[올와오]|\b(?:back\s+together|com(?:e|ing)\s+back|get\s+(?:him|her)\s+back|back\s+with|way\s+back|reunion)\b/i
/** 언제부터 나아지는지 묻는 말 — 답이 앞으로 세 해 안에 있으란 법이 없다. 긴 메모만 읽는다. */
const EASIER = re(
  '(?:편해|나아|좋아)[지질져진]|풀[리릴려린]|(?:트[이일]|트여)|숨통|안정\\s*[을이]?\\s*(?:되|될|돼|찾)|자리[를]?\\s*잡|여유[가]?\\s*생[기길긴]|(?:벗어|빠져)\\s*나|고생[은이]?\\s*(?:끝|언제)|좋은\\s*날',
  '\\b(?:(?:gets?|getting|be|become|feel)\\s+(?:any\\s+|a\\s+(?:bit|little)\\s+|much\\s+)?(?:better|easier|lighter|less\\s+tight)|improves?|eases?\\s+(?:up|off)|turns?\\s+around|picks?\\s+up|on\\s+my\\s+feet|stable|stability|catch\\s+a\\s+break|luck\\s+(?:change|turn)|(?:rough|bad|hard|tough)\\s+(?:patch|time|spell|streak)s?\\s+(?:(?:going\\s+to|gonna|ever|finally|be)\\s+){0,2}(?:end|last|over|pass))\\b'
)
/** 오늘 운세는 평생의 풀이가 아니다 — 사주나 차트를 봐 달라는 말이면 풀이다. */
const READ_ALL = /사주|팔자|차트|풀이|\b(?:charts?|reading|saju)\b/i
/** 투자와 돈 거는 일은 때를 골라 주지 않는다 — 답의 규칙도 그렇다(counselorRules). */
const BETS = re(
  `투자|주식|${START}코인|비트코인|이더리움|가상\\s?화폐|로또|복권|토토(?!로\\s*(?:영화|인형))|도박|카지노|경마|경륜|경정|배팅|베팅|${START}내기(?:에|로|를|\\s*(?:돈|이))|포커|화투|고스톱|슬롯|단타|데이\\s?트레이딩|공모주|펀드|(?:선물|옵션)\\s*(?:옵션|거래|매매|투자)|해외\\s?선물|${START}종목|매수|매도|당첨|돈을?\\s*(?:딸|따는|따고|땄)`,
  '\\b(?:invest\\w*|stocks?|crypto\\w*|bitcoin|ethereum|nfts?|etfs?|forex|futures|(?:my|the|buy|sell|which|more|some)\\s+shares|(?:day|options?|swing)[\\s-]?trad(?:e|er|es|ing)|trading|portfolio|lotter(?:y|ies)|lotto|jackpot|powerball|mega\\s+millions|scratch\\s?cards?|bet(?:s|ting)?|gambl\\w*|casinos?|poker|slots|slot\\s+machines?|roulette|blackjack|sportsbook|horse\\s+rac\\w+|wager\\w*)\\b'
)
export const isBetting = (text: string): boolean => BETS.test(text)
/** 헤어짐과 외도의 때도 고르지 않는다 — 결혼이나 사랑의 좋은 때를 헤어지기 좋은 때로 읽게 된다. */
const PARTING = re(
  `헤어(?:질|져|지[는고면자려기])|이별|이혼|별거|갈라\\s?[서설]|그만\\s*만나|(?:정리|끝)(?:할까|낼까|내야|해야)|${START}바람[을은]?\\s*(?:[^\\s]{1,3}\\s*)?[피폈핀]|외도|불륜`,
  '\\b(?:break(?:ing)?\\s+(?:up|it\\s+off)|split(?:ting)?\\s+up|divorc\\w*|separat(?:e|ed|ing|ion)|leav(?:e|ing)\\s+(?:him|her|them|my\\s+(?:husband|wife|boyfriend|girlfriend|partner))|end(?:ing)?\\s+(?:it|things|(?:the|this|our|my)\\s+(?:relationship|marriage))|cheat(?:s|ed|ing|er)?|affairs?)\\b'
)
/** 이미 헤어진 사이 — 다시 만날지 물으면 헤어지기 좋은 때로 읽힐 말이 아니다. */
const PARTED =
  /헤어[졌진]|이혼했|\b(?:(?<!should\s)(?:we|he|she|they)\s+(?:(?:just|recently|both)\s+)?(?:split|separated|divorced)|broke\s+up|left\s+me)\b/i
export const isParting = (text: string): boolean =>
  PARTING.test(text) && !WED_AGAIN.test(text) && !(REUNION.test(text) && PARTED.test(text))
/** 이미 한 결정을 돌아보는 말 — '2015년에 이직한 거 잘한 거야?'. 앞으로의 때는 답이 아니다. */
const LOOKS_BACK =
  /[한진된은간]\s*(?:거|게|것|걸|선택|결정)[은이을]?\s*(?:정말\s*|진짜\s*)?(?:잘|옳|맞|실수|후회|괜찮)|(?:선택|결정|실수|인연|운명|잘못)이었|잘한\s*(?:거|걸|선택|결정)/
const AHEAD =
  /\bwill\b|\bshould\s+i\b(?!\s+have\b)|\bcan\s+i\b|언제|앞으로|[할될질갈날울]까|[할될]\s*수\s*있/i

/** 여러 해를 통째로 묻는 말('my forties')은 그해 하나를 묻는 말이 아니다. */
const MOST_YEARS = 3

/** still = 다음 두세 달도 대지 않는다 — 헤어짐과 투자. */
type Seen = Pick<TellAsk, 'kind' | 'noTimes' | 'about' | 'whole'> & { still?: boolean }
const seen = (kind: TellKind, noTimes: boolean, still = false): Seen => ({
  kind,
  ...(noTimes ? { noTimes } : {}),
  ...(still ? { still } : {}),
})

/** 남의 사주나 성격을 묻는 말 — 이 사람의 표에는 없다. */
const THEIR_CHART = /\bwhat\s+(?:is|are|was|does|do)\b[^.?!]*\blike\b/i
const theirChart = (clause: string) =>
  READ_ALL.test(clause) || WHO.test(clause) || THEIR_CHART.test(clause)
const LIFE = [MONEY, WORK, STUDY, HEALTH, MOVING]
const LIFE_TOPICS: readonly SoloTopic[] = ['money', 'work', 'study', 'health', 'moving']
/** 그 사람의 마디가 이 메모들의 주제인가 — 사랑과 결혼은 짝과 나의 일이다. */
const theirs = (clause: string, rest: string, who: Whose): boolean => {
  // '남친 직업이 별로인데 결혼해도 될까요?' — 그 사람의 일은 사정이고 나의 결혼을 묻는다.
  if (who !== 'family' && (WEDDING.test(rest) || LOVE.test(rest))) return false
  if (LIFE.some((words) => words.test(clause))) return true
  if (who === 'spouse') return false
  if (who === 'partner') return theirChart(clause)
  return theirChart(clause) || [WEDDING, LOVE, PARTING].some((words) => words.test(clause))
}

function soloKind(text: string, years: readonly number[], long = false): Seen | null {
  const whole = long ? WHOLE_LONG : WHOLE
  // '제 남편은 언제 만나요?' — 아직 만나지 않은 짝이라 만날 때를 센다.
  if (long && FUTURE_SPOUSE.test(text)) return { kind: 'wedding' }
  // 남의 성격은 표에 없다 — 긴 메모는 그 사람과 지내는 나의 이야기를 댄다.
  if (OTHER_PERSON.test(text)) return long ? { kind: 'who' } : null
  const owner = whose(text, theirs)
  // 가족이 치르는 일('딸 결혼', '아들 대학')은 묻는 사람의 결혼이나 시험이 아니라 가족 이야기다.
  if (owner)
    return (owner === 'family' || owner === 'spouse') && (long || !theirChart(text))
      ? { kind: 'family' }
      : long
        ? { kind: 'who' }
        : null
  /** 다시 결혼할지 묻는 사람에게 이혼은 지난 일이다. */
  const again = long && WED_AGAIN.test(text)
  const married = !again && MARRIED.test(text)
  const all = long ? SOLO_LONG : SOLO
  const topics = married ? all.slice(1) : all
  const hit = topics.find(([, words]) => words.test(text))?.[0]
  const bets = BETS.test(text)
  if (hit) {
    // 부부의 일이면 짝을 만날 때는 세지 않는다.
    const together = hit === 'love' || hit === 'wedding'
    const parting = together && (long ? isParting(text) : PARTING.test(text))
    // 허리나 두통에 때를 주면 그때 낫는다는 말이 된다.
    if (long && hit === 'health' && ACHES.test(text)) return seen('health', true, true)
    return seen(hit, together ? married || parting : bets, parting || (!together && bets))
  }
  if (bets) return seen('money', true, true)
  if (married) return seen('love', true, PARTING.test(text))
  if (WHO.test(text) || (long && WHO_MORE.test(text))) return { kind: 'who' }
  // '남자친구가 변했어요' 처럼 달라진 사람의 이야기 — 짝이라고 말하지 않아도 사랑이다.
  if (long && DRIFTING.test(text) && !FRIEND.test(text)) return { kind: 'love' }
  if (years.length && years.length <= MOST_YEARS) return { kind: 'year' }
  // 여러 해를 통째로 묻는 말은 인생 전체처럼 멀리 본다.
  return whole.test(text) || (long && years.length) ? { kind: 'whole' } : null
}
/**
 * 함께 물은 다른 주제 하나 — 일과 돈, 공부, 몸, 이사 가운데. 사랑이나 결혼을 물을 때는 다른 문장으로 따로 물은 것만
 * ('회사에서 만난 사람을 좋아하는데 고백해도 될까요?' 는 일을 묻지 않는다). 없으면 그 사람이 잘하는 것.
 */
function alsoAsked(text: string, kind: TellKind): TellAsk['also'] {
  const life = LIFE_TOPICS.includes(kind as SoloTopic)
  if (!life && kind !== 'love' && kind !== 'wedding') return undefined
  const parts = life
    ? [text]
    : text.split(/(?<=[?？])/).filter((x) => !LOVE.test(x) && !WEDDING.test(x))
  const topic = SOLO_LONG.find(
    ([topic, words]) =>
      topic !== kind &&
      LIFE_TOPICS.includes(topic) &&
      parts.some((x) => (life || /[?？]/.test(x)) && words.test(x))
  )?.[0]
  return topic ?? (life && STRENGTHS.test(text) ? 'who' : undefined)
}
/** 두 사람이 함께 하는 생활의 일 — 사랑과 결혼을 묻는 말이면 그 일은 사정일 뿐이다. */
const TOGETHER: ReadonlyArray<readonly [CoupleTopic, RegExp]> = [
  ['moving', LONG.moving],
  ['work', LONG.work],
  ['money', LONG.money],
  ['study', LONG.study],
  ['family', LONG.family],
]
const coupleTopic = (text: string): CoupleTopic | undefined => {
  if (LONG.wedding.test(text)) return undefined
  const topic = TOGETHER.find(([, words]) => words.test(text))?.[0]
  // 함께 사는 것은 집 이야기가 아니라 두 사람 이야기다 — 집은 계약할 자리로 본다. 잘 맞는지는 저마다의 돈이나 공부에 있지 않다.
  if (topic === 'moving' && ONE_HOME.test(text)) return undefined
  return FITS.test(text) && (topic === 'money' || topic === 'study') ? undefined : topic
}
/** 이미 한 결혼 — 해를 말해도 결혼할 해가 아니다. */
const WEDDED = re(
  MARRIED.source,
  '주년|기념일',
  "\\bwe(?:['’]re|\\s+are|\\s+got|\\s+were|['’]ve\\s+been)\\s+(?:already\\s+|just\\s+)?married\\b"
)
/** 다른 사람이 생겼는지 묻는 말 — 때를 고르지 않는다. */
const SOMEONE_ELSE =
  /(?:다른|딴)\s*(?:여자|남자|사람)[가이]?\s*(?:있|생긴|생겼)|\b(?:(?:seeing|sleeping\s+with|talking\s+to|is\s+there)\s+(?:someone|somebody)\s+else|(?:another|other)\s+(?:woman|man|girl|guy)(?!\s+(?:on\s+the\s+way|baby|child)))\b/i
/** 긴 메모의 두 사람 — 가족과 아이, 돈 거는 일, 헤어짐에는 때를 고르지 않는다. */
function longPairKind(text: string, when: boolean, dated: boolean): Seen | null {
  const owner = whose(text, theirs)
  const about = coupleTopic(text)
  if (owner === 'family') return { ...seen('couple', true), about: 'family' }
  if (owner === 'other') return seen('couple', true)
  const parting = isParting(text) || SOMEONE_ELSE.test(text)
  // 'Should we get married in 2027?' 도 'Is 2027 a good year to get married?' 처럼 결혼할 때를 묻는다.
  const dates = when || (dated && !WEDDED.test(text))
  if (dates && !parting && LONG.wedding.test(text)) return { kind: 'wedding' }
  const quarrel = QUARREL_LONG.test(text)
  if (quarrel && !parting && !FITS.test(text))
    return { kind: 'quarrel', ...(about === 'money' ? { about } : {}) }
  const bets = BETS.test(text)
  // '궁합 좀 봐주세요' 는 '우리 궁합 어때요?' 와 같은 말이다.
  const whole = LIFE_TOGETHER.test(text) || (WHOLE_LONG.test(text) && !FITS.test(text))
  if (![PAIR_LONG, LONG.wedding, LONG.love].some((words) => words.test(text)))
    if (!parting && !quarrel && !about && !bets && !whole) return null
  const topic = parting ? undefined : bets ? 'money' : about
  if (!topic && !quarrel && ACHES.test(text)) return seen('couple', true, true)
  return {
    ...seen('couple', parting || bets || topic === 'family', parting || bets),
    ...(topic ? { about: topic } : whole && !parting ? { whole: true } : {}),
  }
}
function pairKind(text: string, when: boolean): Seen | null {
  // 두 사람의 표에 없는 사람의 일 — 딸의 결혼, 친구의 궁합.
  const owner = whose(text, theirs)
  if (owner === 'family' || owner === 'other') return null
  const parting = PARTING.test(text)
  if (when && !parting && WEDDING.test(text)) return { kind: 'wedding' }
  const quarrel = QUARREL.test(text) && !FITS.test(text)
  if (!PAIR.test(text) && !parting && !QUARREL.test(text)) return null
  if (quarrel && !parting) return { kind: 'quarrel' }
  // 이사나 돈, 아이의 때를 물으면 결혼의 때로 답하지 않는다.
  const other = when && [MONEY, WORK, MOVING, FAMILY, STUDY].some((words) => words.test(text))
  return seen('couple', parting || other, parting)
}

export interface AskOptions {
  /** 두 사람 상담인가. */
  pair: boolean
  birthYear: number
  /** 두 사람 상담에서 저마다의 태어난 해 — 'when he turns 45'. */
  ages?: AgePeople
  /** 묻는 사람의 오늘 'YYYY-MM-DD'. */
  today: string
  /** 긴 메모인가 — 달만 묻는 이어 묻기('그럼 3월에 옮기면 어때요?')도 앞 질문을 잇는다. */
  long?: boolean
}

/** near = 이 질문만 며칠이나 한 달을 묻는다 — 뒤에 '언제'를 물으면 때를 고른다. */
type Asked = TellAsk & { near: boolean; still?: boolean }

/** 앞에서 이어지는 것 — before = 종류가 있던 가장 가까운 앞 질문, blocked = 그 뒤에 막힌 질문이 있었나. */
interface Thread {
  before: Asked | null
  blocked: boolean
  /** 맞거나 쫓긴다고 말한 적이 있나 — 대화가 끝날 때까지 남는다. */
  hurt: boolean
  /** 사람 이야기가 아닌 마지막 질문 — '언제 결혼해요?', '어떤 사람이랑요?' 다음의 '2028년은요?' 는 결혼의 때다. */
  topic: Asked | null
}
const START_OF: Thread = { before: null, blocked: false, hurt: false, topic: null }
/** 맞는 사람에게 사랑, 결혼, 한 해의 좋은 때를 빠뜨리지 말라고 하지 않는다. 돈과 일, 공부는 이어 간다. */
const AFTER_HURT: readonly TellKind[] = ['money', 'work', 'study']

const trim = (raw: string) =>
  // 붙여 넣은 긴 글은 앞뒤만 — 물음은 처음이나 끝에 있다.
  raw.length > 1200 ? `${raw.slice(0, 600)}\n${raw.slice(-600)}` : raw

/** 마음과 사는 이야기 — 앞의 일('가게를 열까요?')을 잇는 말이 아니다. */
const FEELING =
  /마음|답답|외로|불안|두려|행복|허무|공허|자존감|자신감|지겨|재미없|사는\s*(?:게|것)|(?:내|제)가\s*왜|\b(?:happy|happiness|lost|lonely|anxious|afraid|empty|sad|confiden\w*|my\s+life|my\s+purpose)\b/i
/** 오늘이나 이번 주를 물으면 그 두 달이 든 해들. */
const DAYS_NEAR = 60
const yearsNear = (today: string): number[] => [
  ...new Set([today, addDaysYmd(today, DAYS_NEAR)].map((ymd) => Number(ymd.slice(0, 4)))),
]
/**
 * 긴 메모: 읽지 못한 질문 — 앞에 물은 일이 있으면 그 이야기를 잇고, 없으면 두루의 목록이다. 막힌 질문 바로 뒤이거나 아무것도
 * 묻지 않은 말이면 null.
 */
function looseAsk(text: string, { before, blocked, hurt }: Thread, pair: boolean): Seen | null {
  if (blocked || hurt || asksNothing(text)) return null
  if (before && !FEELING.test(text)) {
    const { kind, noTimes, about, whole, still } = before
    return { kind, noTimes, about, whole, still }
  }
  return {
    kind: pair ? 'couple' : TO_SOMEONE.test(text) && !FRIEND.test(text) ? 'love' : 'general',
  }
}
/** 긴 메모: 목록을 주지 않을 질문인가 — 몸과 폭력의 일, 밥과 날씨, 낱말 뜻. */
function isShut(text: string): boolean {
  const not = notOurs(text)
  if (not === 'other')
    return !asksBeside(text, (x) =>
      [...SOLO_LONG.map(([, words]) => words), QUARREL_LONG, PARTING].some((words) => words.test(x))
    )
  return !!not && !asksOfChildren(text)
}

/** 돈이나 일, 결혼 같은 주제가 있나. */
const namesTopic = (text: string): boolean => SOLO_LONG.some(([, words]) => words.test(text))
/** 긴 메모: 고맙다는 말이거나 병원에서 볼 몸의 말이라 목록이 없다 — 다른 일도 물었으면 그 일의 목록이다. */
const isQuiet = (text: string): boolean =>
  cheers(text, (x) => namesTopic(x) || FEELING.test(x)) || isSick(text)
const isSick = (text: string): boolean =>
  isUnwell(text) && !SOLO_LONG.some(([kind, words]) => kind !== 'health' && words.test(text))

/** 두 사람 사이를 묻나 — 'What do we do?', 'Should we buy it?' 는 '우리'를 불렀을 뿐 무엇을 묻는지는 앞 문장에 있다. */
const OF_US = re(
  FITS.source,
  LONG.wedding.source,
  LONG.love.source,
  ONE_HOME.source,
  '사이(?=[가는도]|\\s)|관계|(?:저희|우리)\\s*괜찮|오래\\s?(?:갈|가|만날|함께)|잘\\s?(?:살|지낼)|계속\\s*(?:만나|사귀|함께)',
  '\\b(?:(?:we|it|this)\\s+(?:ever\\s+|really\\s+)?last|(?:are|will)\\s+we\\s+(?:be\\s+)?(?:ok|okay|fine|good)|relationship|between\\s+us|work\\s+out|stay\\s+(?:together|close)|make\\s+it(?:\\s+work)?|surviv\\w*|(?:long\\s+)?distance)\\b'
)
const isPlain = ({ kind, about, whole, noTimes, still }: Seen, asking: string): boolean =>
  kind === 'couple' && !about && !whole && !noTimes && !still && !OF_US.test(asking)
/** 상대가 달라졌다고 말하고도 다른 것을 묻나. */
const ANOTHER_MATTER = re(LONG.wedding.source, LONG.moving.source, ONE_HOME.source, REUNION.source)
/** 사정도 같은 생활의 일인가 — 면접과 합격은 한 가지 일이다. */
const samePart = ({ kind }: Seen, story: string): boolean => {
  const topics = LIFE_TOPICS.filter((topic) => topic === kind)
  const exams: readonly SoloTopic[] = ['work', 'study']
  return (exams.includes(topics[0]) ? exams : topics).some((topic) => LONG[topic].test(story))
}

/** 질문이 부른 사람과 말 — 일에서는 함께 일하는 사람, 사랑과 가족에서는 말이 통하는지와 부모, 형제. */
const CALLED: ReadonlyArray<readonly [Named, readonly TellKind[], RegExp]> = [
  [
    'people',
    ['work'],
    /동료|상사|팀장|동업|(?:부장|과장|대리|사장|선배|후배|팀원|직원)(?:님|들|이?랑|하고|한테|때문)|친구(?:랑|와|하고)|사람들|인간\s*관계|\b(?:cowork\w*|colleagues?|boss|manager|team(?:mates?)?|people|with\s+(?:my|a)\s+(?:best\s+)?friends?|business\s+partners?)\b/i,
  ],
  [
    'talk',
    ['love', 'wedding', 'family'],
    /대화|소통|말이?\s*(?:잘\s*)?(?:안\s*)?통[하해]|말다툼|말싸움|말을?\s*안\s*(?:해|하|걸)|어떻게\s*(?:말|얘기|이야기|전)|싸[우워웠움]|다[투퉈]|다퉜|\b(?:talk(?:ing)?|communicat\w*|argu\w*|fight(?:s|ing)?|fought|how\s+(?:do|should|can)\s+i\s+(?:tell|say)|listens?)\b/i,
  ],
  [
    'parents',
    ['love', 'wedding'],
    /부모|엄마|아빠|어머니|아버지|\b(?:parents?|mom|mum|mother|dad|father)\b/i,
  ],
  [
    'siblings',
    ['family'],
    /형제|자매|남매|언니|누나|오빠|동생|(?<![가-힣])형(?=[이은을과도]|\s)|\b(?:brothers?|sisters?|siblings?)\b/i,
  ],
]
/** 친구와 다퉜거나 멀어졌거나 연락할 일 — 사람 이야기다. '친구가 추천해서 왔어요' 는 아니다. */
const withFriend = (text: string): boolean =>
  FRIEND.test(text) && [QUARREL_LONG, DRIFTING, SMALL_STEP].some((words) => words.test(text))
const calledIn = (text: string, kind: TellKind): Named[] =>
  kind === 'general'
    ? withFriend(text)
      ? ['people']
      : []
    : CALLED.flatMap(([name, kinds, words]) =>
        kinds.includes(kind) && words.test(text) ? [name] : []
      )

/** 이만큼도 남지 않은 동안은 철이 아니라 지금의 일이다. */
const DAYS_SHORT = 28
interface AskedTime {
  years: number[]
  /** 긴 메모: 말한 끝(limits.ts) 가운데 한 해 안의 것. */
  within?: TellAsk['within']
  near?: boolean
  /** 세기에는 먼 때까지 — 인생 전체를 보듯 뒤의 10년까지 댄다. */
  far?: boolean
}
/** 질문이 짚은 해와 동안. */
function timeOf(text: string, before: Asked | null, opts: AskOptions): AskedTime {
  const { birthYear, ages, today, long } = opts
  const currentYear = Number(today.slice(0, 4))
  if (!long) return { years: yearsAskedFor(text, { birthYear, ages, currentYear }) }
  const last = before?.years.length ? Math.max(...before.years) : undefined
  const limit = askedLimit(text, { today, birthYear, year: last })
  if (limit && !(limit.past && ASKS_PAST.test(text))) {
    const { years, span, only, near, far } = limit
    const short = span && span.through < addDaysYmd(span.from, DAYS_SHORT - 1)
    return {
      years,
      ...(span && !short ? { within: { ...span, ...(only ? { only } : {}) } } : {}),
      ...(near || short ? { near: true } : {}),
      ...(far ? { far } : {}),
    }
  }
  const births = [birthYear, ...(ages?.partner ? [ages.partner] : [])]
  const said = withoutAgeNow(text, births, currentYear)
  const years = yearsAskedFor(said, { birthYear, ages, currentYear, last })
  return { years: years.length ? years : newYearIn(text, today) }
}
/** 동안이 한 달 넘게 든 해들 — '여섯 달 안에' 를 12월 말에 물으면 이듬해다. */
const yearsIn = ({ from, through }: DayRange): number[] => {
  const [first, last] = [from, through].map((ymd) => Number(ymd.slice(0, 4)))
  return Array.from({ length: last - first + 1 }, (_, i) => first + i).filter((year) => {
    const [start, end] = [`${year}-01-01`, `${year}-12-31`]
    const since = from > start ? from : start
    return addDaysYmd(since, DAYS_SHORT) <= (through < end ? through : end)
  })
}
/** 때를 말한 글을 지운 나머지 — '그 다음 해는요?', '여섯 달 안에는요?' 가 때만 묻는 말인지 볼 때. */
const withoutTimes = (text: string): string =>
  YEARS_FROM_LAST.reduce((rest, [words]) => rest.replace(words, ' '), withoutLimit(text))

/** '다음 달에 시험이 있어요. 붙을까요?' — 앞 문장의 시험이 어떻게 될지 묻나. */
const ofTest = (asking: string, story: string): boolean => TEST.test(story) && RESULT.test(asking)
/** 긴 메모: 묻는 마디가 언제인지 묻나 — '며칠 전에 엄마랑 싸웠어요' 는 때를 묻지 않는다. */
const whenAsked = (asking: string): boolean =>
  !IS_IT_NOW.test(asking) && (asksWhen(asking.replace(DAYS_AGO, ' ')) || MORE_WHEN.test(asking))
/**
 * 긴 메모: 물은 달을 읽을 글 — '다음 달에 계약이 끝나요. 언제 이사할까요?' 의 다음 달은 사정이라 물은 때가 아니다. 그때 하려는
 * 일이면('다음 달에 이사하려고 해요. 언제가 좋을까요?') 그달도 답이다.
 */
export function textOfTimes(text: string): string {
  const { asking, story } = askedIn(trim(text))
  const beside = !!story && whenAsked(asking) && namesTopic(asking) && !MEANS_TO.test(story)
  if (beside) return `${story.replace(MONTH_AWAY, ' ')}\n${asking}`
  // '3월에 시험이에요. 붙을까요?' 는 그 3월을 묻는다 — 물음표가 있으면 앞 문장의 달은 사정으로 읽힌다.
  return ofTest(asking, story) ? text.replace(/[?？]/g, '.') : text
}

/** 질문 하나의 종류. */
function askOf(text: string, thread: Thread, opts: AskOptions): Asked | null {
  const { before, blocked, hurt } = thread
  const { pair, birthYear, ages, today, long } = opts
  const nearWords = long ? NEAR_LONG : NEAR
  if (!text.trim() || (long ? isShut(text) : notOurs(text)) || (hurt && pair)) return null
  if (long && isQuiet(text)) return null
  const { asking, sentence, story } = long
    ? askedIn(text)
    : { asking: askingPart(text), sentence: '', story: '' }
  const when = long ? whenAsked(asking) : asksWhen(text)
  // '올해 안에 계약이 끝나요. 언제 이사할까요?' — 사정으로 말한 며칠은 물은 때가 아니다.
  const said = timeOf(text, before, opts)
  const time = when && story && said.near ? timeOf(asking, before, opts) : said
  const { within } = time
  /** 한 해 안의 동안을 짚었으면 그 해들 — 한 해의 이야기를 물을 때만 쓴다. */
  const inSpan = within ? yearsIn(within) : []
  /** 짚은 달이나 철('여름', '3월부터 6월') — 긴 메모는 그때를 맨 앞에 적는다. */
  const months =
    long &&
    !within &&
    !time.near &&
    !nearWords.test(text) &&
    (mentionedMonths(text, { birthYear, ages, today }).length > 0 ||
      askedSpan(text, today).length > 0)
  const timed = when || time.years.length > 0 || months || !!within || !!time.near || !!time.far
  if (timed && onlyTime(long ? withoutTimes(text) : text)) {
    if (blocked) return null
    // 앞 질문이 없으면 그해를 묻는 첫 질문이다('내년 어때?').
    if (before) {
      const toWed = pair && when && before.kind === 'couple' && !before.noTimes && !before.about
      // '나는 어떤 사람이야?' 다음의 '언제가 좋아?' 는 그 앞에 물은 일의 때이고, 없으면 두루의 때다.
      const about = long && before.kind === 'who' ? thread.topic : before
      const kind = toWed ? 'wedding' : (about?.kind ?? (when ? 'general' : 'year'))
      const { now: _was, small: _small, within: was, month: _month, ...rest } = about ?? before
      const same = !time.years.length && !within && !time.near
      const said = within && kind === 'year' ? inSpan : time.years
      return {
        ...rest,
        kind,
        when: when || (!!within && before.when),
        near: !!time.near,
        ...(time.near ? { now: true } : {}),
        years: same ? rest.years : said,
        ...(within ? { within } : same && was ? { within: was } : {}),
      }
    }
  }
  const dated = months || !!within || time.years.some((year) => year >= Number(today.slice(0, 4)))
  const read = (raw: string): Seen | null => {
    if (!pair && !long) return soloKind(raw, time.years)
    if (!long) return pairKind(raw, when)
    // 만난 곳으로만 말한 일터는 묻는 일이 아니다.
    const part = raw.replace(MET_AT, ' ')
    if (!pair) return soloKind(part, within ? inSpan : time.years, long)
    // '결혼식 10월에 하려는데' 는 그 결혼식의 때를 묻는다.
    return longPairKind(part, when || (!!months && CEREMONY.test(part)), !!dated)
  }
  // 사정 이야기보다 묻는 문장이 먼저다 — '남친이랑 헤어졌어요. 이직해도 될까요?'는 일을 묻는다. 앞 마디의 사람이 임자인
  // 일('친구가 시험을 봤는데 합격할까요?')은 문장을 다 읽는다.
  const own = read(long && asking !== sentence && whose(sentence, theirs) ? sentence : asking)
  /** 묻는 문장이 해를 묻나 — '면접을 봤어요. 내년은 어때요?'. 해가 앞 문장에도 있으면 그 문장의 일이다. */
  const namesTime = (part: string) => {
    const { years, within } = timeOf(part, null, opts)
    return years.length > 0 || !!within
  }
  const asksYear = () => !story || (namesTime(asking) && !namesTime(story))
  /** 묻는 문장에 제 주제가 없나 — '괜찮을까요?', 'Should we buy it?'. 그러면 글 전체가 묻는 말이다. */
  const bare =
    !own || (!!long && (pair ? isPlain(own, asking) : own.kind === 'year' && !asksYear()))
  const named = bare ? (read(text) ?? own) : own
  let found = named ?? (long ? looseAsk(text, thread, pair) : null)
  if (long && asksOfChildren(text))
    found = pair ? { ...seen('couple', true), about: 'family' } : seen('family', true)
  else if (long && when && !named && !blocked && ALL_OF_IT.test(text))
    found = { kind: pair ? 'couple' : 'general' }
  if (!found) return null
  if (pair) {
    // 'My son has an exam. Will he pass?' 의 he 는 상대가 아니다.
    const their = HE_OR_SHE.test(asking) ? read(text) : found
    if (!their && !long) return null
    if (long && their?.about === 'family' && their.noTimes) found = their
    // 어머니가 아프다는 말 뒤의 어머니 이야기에는 목록이 없다.
    if (blocked && found.about === 'family') return null
  } else {
    const { kind } = found
    // 앞 문장의 아이나 '그'의 일이다 — '아들이 고3이에요. 대학 갈 수 있을까요?', 'Will he get the job?'.
    const child = (kind === 'study' || kind === 'wedding') && asking !== text && tellsOfChild(text)
    const his = HE_OR_SHE.test(asking) && !['love', 'wedding', 'family'].includes(kind)
    if (child || (his && FAMILY.test(text))) found = { kind: 'family' }
    else if (his && !long) return null
    else if (his) found = { kind: 'who' }
    // 해만 묻는 말은 바로 앞의 막힌 질문을 잇는다 — '언제 죽나요?' 뒤의 '2027년은 괜찮을까요?'.
    if (kind === 'year' && blocked && !(long ? WHOLE_LONG : WHOLE).test(text)) return null
    if (hurt && !AFTER_HURT.includes(found.kind)) return null
  }
  // '요즘 자주 다퉈요. 우리 사이 괜찮을까요?' 도 싸운 일을 묻는다.
  const quarrel =
    found.kind === 'quarrel' ||
    (pair && !found.about && QUARREL_LONG.test(story) && !ANOTHER_MATTER.test(asking))
  /** 사정과 묻는 일이 같은 생활의 일인가 — '어제 면접을 봤어요. 합격할까요?'. */
  const alike =
    !bare && (pair ? !!found.about && coupleTopic(story) === found.about : samePart(found, story))
  /**
   * 사정 가운데 때를 정하는 것 — 언제인지나 앞날을 묻는 말에 붙은 '지난달', '지금'은 때를 정하지 않는다. 묻는 문장에 주제가
   * 없으면('화요일에 면접이 있어요. 잘 될까요?') 사정이 곧 묻는 일이고, 주제가 같거나 할지 말지를 물으면 며칠 안의 일만 센다.
   */
  const ahead = LIFE_TOGETHER.test(asking) || (AHEAD.test(asking) && EASIER.test(asking))
  const decides = DECIDES.test(asking) && !HOW_TO.test(asking)
  const cause = when || ahead || !(bare || quarrel || alike) ? '' : story
  const passing = ofTest(asking, story) ? null : decides ? MONTH_AWAY : alike ? MONTH_PAST : null
  const since = passing ? cause.replace(passing, ' ') : cause
  const near = nearWords.test(asking) || !!time.near || (!quarrel && nearWords.test(since))
  const isStep = (part: string) =>
    (SMALL_STEP.test(part) && !THEIR_MOVE.test(part)) || THEIR_WORD.test(part)
  const step = !!long && (isStep(asking) || (bare && MEANS_TO.test(story) && isStep(story)))
  // 어느 달이나 반년의 운세는 평생의 풀이가 아니다 — 그때의 줄만 댄다.
  const reads = found.kind === 'whole' || found.kind === 'year'
  if (long && !pair && reads && !near && (months || within))
    if (FORTUNE.test(text) && !BORN.test(text)) {
      const named = within
        ? [within.from, within.through].map((ymd) => Number(ymd.slice(0, 4)))
        : [...mentionedMonths(text, { birthYear, ages, today }), ...askedSpan(text, today)].map(
            (m) => m.year
          )
      const of = [...new Set(named)].sort((a, b) => a - b)
      const span = within ? { within } : {}
      return { kind: 'year', years: of, when: false, near, noTimes: true, month: true, ...span }
    }
  if (near && !step && ['whole', 'general'].includes(found.kind) && !READ_ALL.test(text)) {
    if (!long) return null
    // 오늘 운세는 평생의 풀이가 아니다 — 올해와 다음 두세 달.
    return { kind: 'year', years: yearsNear(today), when: false, near, now: true }
  }
  // 읽지 못한 이어 묻기('제일 조심할 달은?')는 앞에서 물은 해의 이야기다.
  const goesOn = !named && !!before && found.kind === before.kind && !months && !within
  const years =
    goesOn && !time.years.length && (when || found.kind === 'year')
      ? before.years
      : within && found.kind === 'year'
        ? inSpan
        : time.years
  /** 때를 짚지 않았나 — 짚었으면 그때가 답이다. */
  const open = !years.length && !months && !within
  // 가게가 조용해진 것은 사람이 달라진 것이 아니고, 결혼이나 집, 재회, 앞날을 물으면 그 이야기가 답이다. '왜 변했을까요?' 는
  // 지난 일 같아도 지금의 일이다.
  const drifting =
    !!long &&
    open &&
    !when &&
    !ahead &&
    (pair ? bare || !found.about : ['love', 'family', 'general'].includes(found.kind)) &&
    !SHOP.test(text) &&
    !ANOTHER_MATTER.test(asking) &&
    DRIFTING.test(text)
  const past =
    !drifting && (LOOKS_BACK.test(asking) || ASKS_PAST.test(asking)) && !AHEAD.test(asking)
  const ask: Asked = {
    ...found,
    ...(past ? { noTimes: true } : {}),
    ...{ years, when, near },
    ...(within ? { within } : {}),
  }
  if (!long) return ask
  const also = pair ? undefined : alsoAsked(text.replace(MET_AT, ' '), ask.kind)
  const settled = past || !!found.still || !open || ['whole', 'who', 'year'].includes(ask.kind)
  /** '지난주에 헤어졌는데 돌아올까요?' — 헤어진 것은 지난주지만 돌아올 때는 앞으로의 철이다. */
  const justNow = (part: string) => JUST_NOW.test(part) && !REUNION.test(asking)
  const nowAsked =
    !settled &&
    (near ||
      drifting ||
      justNow(since) ||
      (!alike && !decides && THESE_DAYS.test(since)) ||
      (!when && (justNow(asking) || THESE_DAYS.test(asking))))
  /** 두 사람의 앞날 전체 — 해나 달을 짚었거나 지금 일이면 그때가 답이다. */
  const whole = !!found.whole && !past && !near && !nowAsked && open
  const later =
    !past &&
    !found.still &&
    !found.noTimes &&
    !near &&
    !nowAsked &&
    !within &&
    (ask.kind === 'whole' || whole || time.far || ((when || AHEAD.test(text)) && EASIER.test(text)))
  // 작은 일은 앞의 사정이 아니라 묻는 문장에 있어야 한다 — '전화가 왔어요. 이직할까요?'는 이직을 묻는다. 다치게 한 사람에게
  // 연락할 날은 고르지 않는다.
  const small = !hurt && !settled && (step || drifting)
  const about = [ask.kind, also, ask.about]
  const working = about.includes('work') || about.includes('money')
  // 읽지 못한 이어 묻기는 앞에서 물은 가게와 자리의 이야기다.
  const same = !named && found.kind === before?.kind ? before : null
  const shop = working && (SHOP.test(text) || !!same?.shop)
  const premises = working && (SHOP.test(text) || PREMISES.test(text))
  const place = pair
    ? ask.kind !== 'quarrel' &&
      (ONE_HOME.test(text) || LONG.moving.test(text) || (ask.about === 'work' && premises))
    : about.includes('moving') || premises
  const called = pair ? [] : calledIn(text, ask.kind)
  const { whole: _whole, ...rest } = ask
  return {
    ...rest,
    ...(whole ? { whole } : {}),
    ...(also ? { also } : {}),
    ...(nowAsked || small ? { now: true } : {}),
    ...(small ? { small: true } : {}),
    ...(when && HARD_WHEN.test(asking) ? { hard: true } : {}),
    ...(shop ? { shop: true } : {}),
    ...(place || same?.place ? { place: true } : {}),
    ...(later ? { later: true } : {}),
    ...(called.length ? { named: called } : {}),
  }
}
const told = (ask: Asked | null): TellAsk | null => {
  if (!ask) return null
  const { near, still: _still, ...rest } = ask
  return near ? { ...rest, noTimes: true } : rest
}

/** 이번 질문과 바로 앞 질문의 종류. earlier 는 오래된 것부터, 묻는 사람의 말만. all 은 앞 질문들마다의 종류. */
export function readAsks(
  question: string,
  earlier: readonly string[],
  opts: AskOptions
): { now: TellAsk | null; before: TellAsk | null; all: Array<TellAsk | null> } {
  let thread = START_OF
  const all: Array<TellAsk | null> = []
  for (const raw of earlier) {
    const text = trim(raw)
    const ask = askOf(text, thread, opts)
    all.push(told(ask))
    thread = {
      before: ask ?? thread.before,
      blocked: ask
        ? false
        : thread.blocked || notOurs(text) === 'body' || (!!opts.long && isSick(text)),
      hurt: thread.hurt || isViolent(text),
      topic: ask && ask.kind !== 'who' ? ask : thread.topic,
    }
  }
  return { now: told(askOf(trim(question), thread, opts)), before: told(thread.before), all }
}
