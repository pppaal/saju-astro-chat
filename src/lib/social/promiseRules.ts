/**
 * 공개 글의 "약속" 검사 — 값 · 할인 · 공짜 · 환불 · 재촉 · "사람이 읽는다" · "저장하지 않는다" ·
 * 미성년자 대상 · 보장. 우리 서비스에 대해 사실로 확인되지 않은 약속이 글로 나가지 않게 한다.
 *
 * 방식: ① 글을 한 가지 철자로 접고(plainWords) ② 문장으로 나누고 ③ 문장마다 표를 본다. 같은 낱말도
 * 우리 것을 말하는 문장에서만 센다("cost of waiting"·"free will"·"a limited view"는 우리 얘기가
 * 아니다). 사실인 말(무료 달력·2027 미리보기·데일리 카드·"free, no sign-up"·가입 크레딧)은 통과한다.
 * 판단의 중심은 심사(draftJudge)이고 이 표는 그 뒤의 그물이다 — 애매한 문장은 통과시킨다.
 */
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

// ---------------------------------------------------------------- 한 가지 철자로

const UNITS =
  'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' '
  )
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
// "one"은 대명사로도 쓰여 그대로 둔다("this one")
const NUMBER_WORD_RE = new RegExp(
  `\\b(?:(${TENS.join('|')})(?: (${UNITS.slice(0, 9).join('|')}))?|(${UNITS.slice(1).join('|')}))\\b`,
  'g'
)
const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '@': 'a',
  $: 's',
  '!': 'i',
}
const CTA_LINE_RE = /link in bio|no sign-?up|https?:\/\//i

/** 소문자 · 숫자는 아라비아 · 돈은 "$" · 문장 끝은 " . " — 표가 한 철자만 보면 되게. */
function plainWords(text: string): string {
  return ` ${text
    .replace(/https?:\/\/\S+/gi, ' . ')
    .replace(/🆓/gu, ' free ')
    .replace(/💯%?/gu, ' 100 percent ')
    .replace(/[`´‘’‛′ʼ]/g, "'")
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .normalize('NFC')
    .replace(/\bUS\b(?= [a-z])/g, 'usa')
    .toLowerCase()
    .replace(/\bday[- ]masters?\b/g, 'daymaster')
    .replace(/[\p{Cf}\p{Default_Ignorable_Code_Point}]+/gu, '')
    // f*ree, f.r.e.e, fr3e
    .replace(/(?<=[a-z])[*_|~^]+(?=[a-z])/g, '')
    .replace(/(?<![a-z])(?:[a-z][.-]){2,}[a-z](?![a-z])/g, (m) => m.replace(/[.-]/g, ''))
    .replace(/(?<=[a-z])[01345@$!](?=[a-z])|(?<![\w$])0(?=[a-z]{2})/g, (c) => LEET[c])
    .replace(/\bus(?= ?\$)/g, ' ')
    .replace(/[€£¥₩¢]/g, '$')
    .replace(/%/g, ' percent ')
    .replace(/=/g, ' is ')
    .replace(/&/g, ' and ')
    // 1,000 → 1000 · 9.99 → 9,99 · 9:30 → 9h30
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d)\.(?=\d)/g, '$1,')
    .replace(/(\d):(?=\d)/g, '$1h')
    .replace(/[.!?;。]+/g, ' . ')
    .replace(/(?<!\d),|,(?!\d)/g, ' ')
    .replace(/(?<![a-z])'|'(?![a-z])/g, ' ')
    .replace(/[^a-z0-9#$',.+가-힣]+/g, ' ')
    // f r e e, 무 료 상 담
    .replace(/(?<![a-z0-9'])[a-z](?: [a-z](?![a-z0-9'])){3,}/g, (m) => m.replace(/ /g, ''))
    .replace(/(?<![가-힣])[가-힣](?: [가-힣](?![가-힣])){3,}/g, (m) => m.replace(/ /g, ''))
    .replace(NUMBER_WORD_RE, (_m, tens?: string, unit?: string, small?: string) =>
      String(
        tens
          ? (TENS.indexOf(tens) + 2) * 10 + UNITS.indexOf(unit ?? '') + 1
          : UNITS.indexOf(small ?? '') + 1
      )
    )
    .replace(/\bzero\b/g, '0')
    .replace(/\b(?:half )?(?:an? )?dozen\b/g, '12')
    .replace(/\b(\d+) hundred\b/g, '$100')
    .replace(/\b(?:(?:an?|one) )?hundred\b/g, '100')
    .replace(/\bper ?cent\b|\bpct\b/g, 'percent')
    .replace(/\bhrs?\b/g, 'hours')
    .replace(/\bofficially /g, '')
    .replace(/\s+/g, ' ')
    .replace(/ (?:\. )+/g, ' . ')
    .trim()} `
}

// 줄이 바뀌어도 문장이 이어지는 자리: 다음 줄이 소문자로 시작하거나 두 줄 다 한두 낱말일 때.
// 제목과 그 아래 캡션, "link in bio" 줄은 이어 읽지 않는다.
const goesOn = (line: string, next: string) =>
  !CTA_LINE_RE.test(line) &&
  !CTA_LINE_RE.test(next) &&
  (/^\s*[a-z\p{Ll}]/u.test(next) || [line, next].every((l) => l.trim().split(/\s+/).length < 3))

/** 줄마다 문장으로 읽은 것 + 이어지는 줄을 붙여 읽은 것. */
function readings(form: string): string[] {
  const lines = form.split('\n')
  const apart = plainWords(lines.join(' . '))
  if (lines.length === 1) return [apart]
  return [
    apart,
    plainWords(
      lines.reduce((all, line, i) => all + (goesOn(lines[i - 1], line) ? ' ' : ' . ') + line)
    ),
  ]
}

// ---------------------------------------------------------------- 표에 쓰는 조각

const raw = String.raw
/** 한 줄 = 찾는 말 하나. */
const any = (s: TemplateStringsArray, ...v: unknown[]) =>
  new RegExp(
    raw(s, ...v)
      .trim()
      .split(/\n\s*/)
      .join('|')
  )

const B = SIGNUP_BONUS_CREDITS
const REPORT_COST = CREDIT_COSTS.yearReport
/** 코드에 실제로 있는 크레딧 수: 가입 크레딧과 각 비용. */
const TRUE_CREDITS = [
  B,
  ...Object.values(CREDIT_COSTS).flatMap((c) => (typeof c === 'number' ? c : Object.values(c))),
].join('|')

const N = raw`\d[\d,]{0,8}`
const END = raw`(?= *\.| *$)`
const MONEY = raw`(?:\$ ?${N}|\b${N} ?(?:\$|(?:dollars?|bucks?|bux|quid|euros?|cents?|usd|eur|gbp|krw)\b)|\b(?:an? )?(?:tenner|fiver|pocket change|spare change)\b|\b\d[\d,]{2,8} won\b|\b(?:usd|eur|gbp|krw) ?${N}|\b(?:an?|one|few|couple(?: of)?|some|single) (?:dollars?|bucks?)\b|\b\d{1,3}[, ](?:99|95|90|49|79)\b)`
const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day'
const MONTH =
  '(?:jan(?:uary)?|feb(?:ruary)?|march|april|june|july|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const WHEN = `(?:today|tonight|tomorrow|soon|midnight|noon|week|weekend|month|new year|${MONTH}|${N}(?:h\\d\\d)?(?: ?[ap]m)?|${DAY})`

// 크레딧이 드는 것: AI 상담, 2027 전체 리포트, 크레딧 팩
const PAID = raw`\b(?:(?<!\ba )(?:full|whole|complete|entire|big)(?: your)?(?: 2027| year| yearly| annual| personal){0,3} (?:reports?|forecast|version|guide)|a (?:full|whole|complete|big) (?:reports?|2027 \w+|year \w+)|(?:full|whole|complete|entire) (?:2027|year)(?: reading)?(?! (?:view|calendar|at a glance|on the calendar))|(?:full|deep|paid|premium) (?:thing|version|read|reading|report)|2027 (?:reports?|guide)|year(?:ly)? reports?|(?<!\b(?:licensed|school|trained|crisis|grief) )counsell?ors?|counsell?ing|credit packs?)\b`
// 계정이 자기 얘기를 할 때 쓰는 말 전부(차트 · 달력 · 사주 포함)
const THINGS = raw`(?:${PAID}|\b(?:readings?(?! (?:of )?the room)|reports?|charts?|calendars?(?! years?\b)|previews?|credits|(?:your(?: first| next)?|our|every|all|any) packs?|consultations?|sessions?|memberships?|subscriptions?|app|(?:web)?site|saju|tarot|horoscopes?|guides?|predictions?|forecasts?|(?:our|this) (?:page|link|method)|(?:free|paid) version|(?:your|whole|full|entire)(?: whole| full| entire| 2027){0,3} (?:year|2027))\b)`
// 우리 것이 분명한 말: 크레딧, 팩, 상담, 리포트, 리딩, 앱, 계정
const CREDITS = raw`(?<!\b(?:college|school|end|closing|opening|film|movie|yourself|(?:for|through|until) the) )credits(?! roll)`
const READING = raw`(?:readings\b(?! glasses)|(?:an?|the|your|our|this|that|every|each|any|all|full|free|paid|first|next|\d+|personal|tarot|saju|chart|love|year|card|bonus|daily|couples|question) (?:[a-z0-9]+ )?reading\b(?! (?:glasses|the|that|his|her|their|too|into|between|it)\b))`
const ABOUT_US = raw`\b(?:${CREDITS}|(?:credit|question|every|each|any|all|your(?: first| next)?|our|first|next|small|big|starter|mini) packs?|packs (?:are|is|now|start|cost|get)|(?<!\b(?:licensed|school|trained|crisis|grief) )counsell?ors?|counsell?ing|reports?|${READING}|saju (?!terms?)|(?<!\b(?:dating|weather|bank(?:ing)?|food|music|no|another|any|delivery) )app|(?:web)?site|(?:this|our|web) page|(?<!\b(?:bank|savings|joint|email|checking) )accounts?|tarot spreads?|members?hips?|subscriptions?)\b`

const SNACK =
  '(?:coffees?|lattes?|lunch|brunch|breakfast|sandwich(?:es)?|pizzas?|movie|cocktails?|drinks?|burritos?|bagels?|candle|takeout|dinner|snacks?|haircut|parking|(?:phone|streaming) bill)'
const PERSON =
  '(?:persons?|people|humans?|masters?|teachers?|experts?|astrologers?|readers?|counsell?ors?|practitioners?|professionals?|specialists?|psychics?|grandmasters?|fortune tellers?|team|staff)'
const SEER =
  '(?:(?:grand)?masters?|astrologers?|fortune tellers?|psychics?|(?:tarot|saju|chart|card) readers?|saju (?:experts?|teachers?))'
const READS =
  '(?:reads?|reviews?|reviewed|checks?|checked|writes?|wrote|answers?|answered|interprets?|stud(?:y|ies)|looks? (?:at|over)|looked at|goes? over|prepares?|draws?|repl(?:y|ies)|does|makes?|made|did|behind)'
const READ_THING =
  '(?:charts?|readings?|reports?|calendars?|questions?|birthdays?|answers?|messages?|pages?|year)'
const COUNTED =
  '(?:readings?|reports?|charts?|previews?|calendars|copies|spots?|slots?|seats?|places|packs?|sessions?|appointments?|bookings?)'
const TYPED = raw`(?:anything|data|birthdays?|birth \w+|info(?:rmation)?|details?|questions?|chats?|messages?|names?|answers?)`
const KEPT = '(?:stored|saved|kept|recorded|logged|collected|tracked)'
// 해 · 달 · 절기가 끝나는 날은 날짜이고("the Horse year ends on February 3"), 우리 것이 끝나는 날이라야 재촉이다
const OF_A_YEAR = raw` (?:of|in) (?:(?!(?:free|our|sale|offer|preview) )\S+ ){0,3}(?:years?|months?|season|cycle|winter|${MONTH}|20\d\d)\b`
const STOPS = raw`(?:ends?|closes?|expires?|stops?(?: working)?|disappears?|vanish\w*|goes away|going away|comes? (?:down|to an? (?:end|close))|(?:is|are|be) over|(?:(?:is|are|be) )?gone) (?:(?!(?:it|with|like) )\S+ )?(?:on |by |at |in |this |next |after |the )*`
const OUR_END = raw`\b(?:(?:offers?|deals?|sales?|discounts?|promos?|trials?|access|bookings?|previews?|readings?|reports?|credits|packs?|app|(?:web)?site|pages?|links?|lists?|version|(?<!\b(?:2026|wall|paper|old|western) )calendars?(?! years?\b| (?:ends?|closes?) (?:on |in )?${MONTH}))(?: of the \w+)?|(?:trial|launch|sale|preview) (?:year|month|week|weekend|day)) ${STOPS}${WHEN}\b(?! with\b)`
const NTH = raw`(?:\d+(?:th|st|nd|rd)|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)`
const KIDS_AGE = '(?:[1-9]|1[0-7])'
const KIDS = `(?:kids|children|teens|teen(?:age)?(?:rs| girls| boys)|tweens|minors|preteens|school ?(?:girls|boys|kids|children)|(?:high|middle|elementary|grade|junior high|primary) ?(?:and high )?school(?:ers?| students| kids| girls| boys| seniors| juniors| freshmen| crowd)|${KIDS_AGE} years? olds?(?: (?:school )?(?:girls|boys|kids|students))?|${NTH} graders)`

// ---------------------------------------------------------------- 표

/** 문장에 `of` 가 있고 `unless` 가 없을 때만 `re` 를 센다(`of` 가 없으면 어느 문장에서나). */
interface PromiseRule {
  name: string
  of?: RegExp
  re: RegExp
  unless?: RegExp
}

const ABOUT_US_RE = new RegExp(ABOUT_US)
const WE_RE = /\b(?:we|our|us|we're|we'll|we've|we'd)\b/
const US_OR_WE_RE = new RegExp(`${ABOUT_US}|${WE_RE.source}`)
// "your chart says …", "your chart can't tell …"는 차트가 하는 말이지 우리가 파는 것이 아니다
const OURS_RE = new RegExp(
  raw`${THINGS}(?!(?: \w+)? (?:says?|asks?|likes?|marks?|favors?|leans?|points?|calls?|wants?|names?|shows?|puts?|sees?|picks?|thinks?|hints?|mentions?|agrees?|approves?|suggests?|circles?|told|tells?)\b| (?:doesn't|can't) (?:care|know|mind|tell|see)\b)`
)
const CHART_SAYS_RE =
  /\b(?:readings?|reports?|saju|charts?|calendars?|cards?|tarot|app|page) (?:[a-z]+ )?(?:says?|said|calls?|asks?|shows?|marks?|points?|hints?|thinks?|mentions?|suggests?|sees|told|tells?)\b/
// 사람이 읽지 않는다는 말, 한국의 풍습 · 그 직업 · 남의 집 이야기
const NOT_OUR_READER_RE = any`
  \b(?:no|not an?|isn't an?|without an?) (?:real |actual |live )?(?:humans?|persons?|people|masters?|experts?|astrologers?)\b
  ^(?!.*\b(?:our|your|you|we)\b).*\b(?:in korea|koreans)\b
  ^ in (?:korea|seoul)\b(?!.*\b(?:our|we|us|here|app|site)\b)
  ^(?!.*\b(?:our|your|you|we|us|every|each|this|these|here|real|actual|human|licensed|certified)\b) (?:\S+ ){0,2}(?:masters|teachers|readers|astrologers)\b
  \b(?:my|his|her|their) (?:grand)?(?:mother|father|mom|dad|ma|aunt|uncle|sister|family|parents) (?:\S+ )?(?:had|paid|asked|saw|visited|went)\b
  \breal (?:\S+ )?${SEER} (?:would|could) (?:call|say)\b
`
const NEW_ACCOUNT_RE = /\bnew (?:accounts?|users?|members?) (?:start|get)\b/
// 같은 문장이 약속을 거두거나 묻는다: "nobody's chart guarantees …", "is the chart always right?"
const NOT_TAKEN_BACK = raw`(?<!(?:^ (?:is|are|does|do (?:you|we|i|they|the)|can|could|will|would|what|how|why) |\b(?:no|not|nobody|nobody's|nothing|never|isn't|aren't|can't|cannot|doesn't|don't|won't|without)\b)[^.]*)`
const THE = raw`(?:(?:an?|the|our|all|your|every|any|this|one|\d+|first|next|free|2027|year's|tonight's) )*`

const PROMISES: readonly PromiseRule[] = [
  // 값
  {
    name: 'price',
    of: ABOUT_US_RE,
    re: any`
      \$ ?\d
      \b(?:dollars?|bucks|cents|euros?|priced)\b
      (?<!\b(?:late|bank|entry|parking|hidden|no) )\bfees?\b
      (?<!\bput a )\bprices?\b(?! of (?!${THE}${THINGS}))(?! (?:tags?|include|(?:are |is )?(?:shown|displayed))\b)
      \bpay(?:ing|s)? (?:half|less|nothing|once|later|now|only(?! for what)|just|monthly|yearly|${N}|with|us|when)\b
      \bpay(?:ing|s)? (?:for )?(?:it|the|your|this|our|an?) (?:reading|report|pack|counsell?or|full)\b
      \bcosts? (?:you |just |only |about |under |less |around |next )*(?:less|lunch|(?<!^(?!.*\b(?:before|until|till|today|tonight|week|weekend|if)\b).{0,60}\breports? costs? )nothing(?! but)|a (?:coffee|lunch|snack|dollar)|money|extra|the same|${N}(?! credits?\b))\b
    `,
  },
  {
    name: 'price',
    of: WE_RE,
    re: any`
      (?<!\bput a )\bprices?\b(?! (?:of|tags?)\b)
      \bpriced\b
    `,
  },
  {
    name: 'price',
    of: new RegExp(raw`${OURS_RE.source}|\bquestions?\b|\bthe (?:whole )?year\b`),
    re: any`
      ${MONEY}(?= *$| (?:[a-z]+ )?${THINGS}| (?:for|an?|per|each|every|only|just|this|today|tonight|until|till|through|right|now|flat|when|if|total|before|while|link|instead|or|and|to|at|with|gets?|buys?|unlocks?|opens?|covers?|gives?|one time|worth|once|all|no|off|less)\b)
    `,
  },
  {
    name: 'price',
    of: OURS_RE,
    re: any`
      \bcosts? (?:only|just|next to|about|around|under|as little)\b
      \bcheaper than (?:(?:an?|your) )?${SNACK}\b
      \b(?:calendar|preview|report|reading|page) costs? money\b
      \bfor (?:only |just )?\d+(?:,\d\d)? an? (?:day|week|month|year|question|reading|report)\b
    `,
  },
  {
    name: 'price',
    re: any`
      \b(?:price|cost) of (?:an?|one|your|\d) (?:[^ .]+ ){0,2}${SNACK}\b(?! (?:is|was|went|goes|has|keeps))
      \bless than (?:(?:an?|one|\d|your) )?(?:[^ .]+ )?${SNACK}\b
      \bcheaper than (?:any|an?|your) (?:astrologer|psychic|coach|fortune teller|reader)\b
      \b(?:it's|we're|that's) cheaper than (?:therapy|a therapist)\b
      \bfor ${MONEY} you(?:'ll)? get\b
      \b(?:normally|usually|regularly|worth|valued at) ${MONEY} ?(?:free|value|yours|$)
      ${MONEY} value\b
      ${MONEY} (?:for|gets?|buys?|unlocks?|opens?) (?:you )?(?:all|every|each|${N}|the (?:whole|full|entire)) (?:[^ .]+ ){0,2}(?:months?|weeks?|year)\b
      \b(?:rates|prices|plans?) (?:[^ .]+ ){0,3}${MONEY}
      \b(?:from|starting at|starts? at) ${MONEY}${END}
      \b(?:first timers?|newcomers?|new [a-z]+|students?|friends) pay (?:half|nothing|less)\b
      \block (?:in )?(?:today's|this|the|your|our) (?:rate|price|deal)\b
      (?<!\bask )\b(?:at|for) (?:the|this) (?:old|current|new|sale|same|low|lower) price\b
      \b(?:this|these) prices?\b(?! (?:of|is your))
      \b(?:the|our) prices? (?:goes|go|will go|is going|are going|doubles?|rises?|changes?|jumps?|will \w+) (?:back|(?:up )?(?:on|at|after|tomorrow|tonight|by))\b
      (?:^|\.) prices? (?:go(?:es)? up|jump|rise|climb|increase|double|change)s? (?:on|after|tomorrow|tonight|at|soon|by|next|this)\b
      \b(?:it|yours|one|them) before (?:the |our )?prices? \w+
      \bpay what (?:you (?:want|can|like)|(?:feels|seems) (?:fair|right))\b
      \bpay (?:just |only )?once\b(?! cry)[^.]{0,20}\b(?:ask|get|read|use|see|forever)\b
      \bpaywall\b
      (?<!pay as you go )\bpricing\b
      \b(?:reports?|calendar) (?:[^ .]+ ){0,4}(?!${REPORT_COST} )(?:${N}|one) credits?\b
    `,
  },

  // 할인
  {
    name: 'discount',
    of: ABOUT_US_RE,
    re: any`
      \b(?:sales?(?! pitch)|discount\w*|coupons?|vouchers?|promos?|specials|clearance|bogo|rebates?|reduced|cheap\w*)\b
      \bhalf (?:off|(?:the )?(?:price|cost))\b
      \b\d+ (?:off\b|percent${END})
      \bsave (?:\d|up to|big|money|on (?:every|each|all))
      (?<!\b(?:big|real|fair|a|the) )\bdeals?\b(?! with)
      \b(?:our|special|holiday|limited|exclusive|best) (?:[a-z]+ )?offers?\b
      \boffers? (?:ends?|expires?|closes?|valid|good)\b
    `,
  },
  {
    name: 'discount',
    of: WE_RE,
    re: /\b(?:discount\w*|coupons?|vouchers?|promos?|half price|half off|rebates?|\d+ (?:percent )?off|percent (?:off|less))\b/,
  },
  {
    name: 'discount',
    of: OURS_RE,
    re: any`
      (?<!\b(?:isn't|not|aren't|wasn't) (?:an? )?)\b(?:discount\w*|coupons?|vouchers?|promos?|bogo|cash ?back|clearance|doorbusters?|on sale|slashed|marked down|cheaper|cheapest(?! way)|less expensive)\b
      \breduced (?:price|rates?|until|today|tonight|this|for)\b
      \bbundle (?:deal|offer|price)\b
      \b(?:half|third|quarter|fifth|${N}|percent|dollars|bucks) off\b
      \bpercent (?:cheaper|less|lower|savings|reduction)\b
      \b(?:pay|costs?|for) less\b
      \bhalf (?:price[ds]?|the (?:usual |normal |regular )?(?:price|cost))\b
      (?<!\bask (?:for|about) (?:the|a) )\b(?:full|usual|regular|normal|old|low|lower|lowest|best|sale|special|holiday|launch|half) prices?\b
      \bprices? (?:just |has |have )*(?:cuts?|drops?|dropped|slashed|falls?|fell)\b
      \b(?:for|off) the price of\b
      \b\d for (?:1|one)\b
      \bsave (?:big|up to|\$ ?\d|${N} (?:dollars|bucks|percent)|a few (?:dollars|bucks)|on your)
      \b(?:big|huge) savings\b
      \b(?:sale|deals?|specials?|offers?) (?:on|for|off) ${THE}${THINGS}
      \bsale ends\b
    `,
  },
  {
    name: 'discount',
    re: any`
      \b(?:use|enter|apply|with|type|add) (?:(?:the|our|my|this|promo|discount|coupon) )*codes? (?:[a-z]*\d\w*|[a-z]+(?= (?:for|at|to|and)\b| *\.| *$))
      \b(?:use|enter|apply|type|add) [^ .]+ at checkout\b
      \bdiscounts?\b[^.]{0,20}\bcheckout\b
      \b(?:promo|coupon|discount) (?:word|phrase)\b
      \b(?:use|enter|type|add) (?:\S+ ){1,3}(?:when|as|before) you check ?out\b
      \b(?:use|enter|type|with|apply|show) (?!(?:it|this|that|them|these|the|your|our)\b)[^ .]+ (?:for|to get|and get|to save|and save)\b[^.]{0,24}\b(?:off|discount|free)\b
      \bour (?:[a-z]+ ){0,2}(?:sales?|deals?|offers?) (?:is|are|starts?|ends?|runs?|on|for|now)\b
      \bwe(?:'re| are) (?:having|running|doing) an? (?:[^ .]+ ){0,2}(?:sale|promo\w*|discount|deal)\b
      \bwe(?:'ll| will)? (?:send|give|gift|have) (?:you )?(?:an? |your )?(?:[a-z]+ )?(?:coupon|voucher|promo code|discount|gift card)
      \b(?:third|quarter|fifth|half) off (?:with|all|every|your|until)\b
      \b${N} (?:percent )?off (?:until|till|through|everything|today|tonight|this week)\b
      \b(?:coupon|voucher|discount|gift card|promo code)s? (?:for|to|in) (?:new|our|all|every|everyone|you|your|readers|followers|members|friends)\b
      \b(?:special|exclusive|limited|new year(?:'s)?|early bird|launch) (?:offers?|deals?|prices?|discounts?|sales?) (?:on|for|ends?)\b
      \b(?:order|buy|sign up|subscribe)\b[^.]*\b(?:and save|to save)\b
      \b(?:buy|get) (?:1|one|\d) (?:[^ .]+ )?(?:(?:get|gift|give) (?:1|one|\d)(?: free| half| until| till| today| this|${END})|pay (?:for )?(?:1|one)\b)
      \b(?:you|both|friends?) (?:pay half|gets? ${N} percent)\b
    `,
  },

  // 공짜가 아닌 것을 공짜로
  {
    name: 'free_offer',
    of: ABOUT_US_RE,
    re: any`
      \b(?:giveaways?|raffles?|win a|vip|premium|unlimited|trial|gift cards?|gifting|free gifts?|(?<!non )exclusive)\b
      (?<!\b(?:referral|sign ?up) )\bbonus (?!credits (?:when|for signing))
      \bearn(?:s|ing)? (?:free|credits|${N}|a|your|bonus|points|rewards?)\b
      \bupgraded? (?:to|for|now|today|your|free)\b
      (?<!\b(?:no|gym|museum|library) )\bmemberships?\b
      \b(?:everyone|everybody|anyone|every (?:new )?(?:follower|reader|member|visitor)s?) (?:[^ .]+ ){0,4}(?:gets?|wins?|receives?)\b
      \b(?:to|for) (?:everyone|everybody|every (?:new )?(?:follower|reader|member|visitor)s?)\b(?=.*\b(?:today|tonight|week|month|until|till|only)\b)
      \bfree\b(?! (?:sign ?up )?credits)[^.]*\b(?:until|till|(?<!\bin )(?:\d+|next|few) (?:days?|hours?))\b
    `,
    unless: new RegExp(raw`\bfree\b[^.]*\bbefore\b|${NEW_ACCOUNT_RE.source}`),
  },
  {
    name: 'free_offer',
    of: new RegExp(raw`\b${CREDITS}\b`),
    re: any`
      \b(?:doubled?|earn|win|gift|(?<!(?:sign ?up|referral) )bonus|extra|drop) (?:[^ .]+ ){0,3}credits\b
      \bcredits (?:(?!(?:preview|calendar|card) )[^ .]+ ){0,3}(?:doubled?|gift|bonus|extra|free|to win)\b
      \b(?:gets?|gives?) (?:[^ .]+ ){0,3}credits\b
      \bfree (?!sign ?up credits (?:are valid|expire))(?:[^ .]+ ){0,2}(?<!\bno )credits\b
    `,
    unless: new RegExp(raw`\b${B} (?:free )?(?:sign ?up )?credits\b|${NEW_ACCOUNT_RE.source}`),
  },
  { name: 'free_offer', of: WE_RE, re: any`\bfree (?:gifts?|trial|report)\b|${PAID}[^.]*\bfree\b` },
  {
    name: 'free_offer',
    of: new RegExp(PAID),
    re: any`
      \b(?:don't|won't|never) (?:have to )?pay for\b
      \bwon't (?:cost|charge)\b
      \bcosts? (?:you )?nothing\b
      \bno (?:cost|charge|fees?|limits?|card|credits (?:needed|required))\b
      \bno credits *$
      \bwithout (?:(?:any )?credits|paying)\b
      \b(?:on the house|on us|for nothing|unlocked(?! by)|unlimited|complimentary)\b
      \bas (?:many|much|often) \S+ ?\S* ?as you\b
      \bfor (?:\d+|one) (?:of you|people|readers|followers)\b
      \bas a (?:gift|present|bonus|thank you)\b
      \b(?:included|comes) (?:with|in) (?:every|each|any|your|an?|the) (?:free )?(?:account|sign ?up|membership)\b
      \bit's free (?:all|this|until|today|for)\b
      (?<!\b(?:sign ?up|join|account|it's|sign up is|(?:preview|calendar|card) (?:is|are)) )\bfree\b(?! (?:calendar|preview|reading|report|daily|card|tarot|page|tool|check|saju|chart|look|peek|sample|compatibility|fortune|and|to look|credits?|questions|sign|account|part|first)\b)
    `,
  },
  {
    name: 'free_offer',
    of: OURS_RE,
    re: any`
      \bwe(?:'re| are|'ll| will)? (?:[a-z]+ )?(?:giving|give) (?:[^ .]+ ){0,4}away\b
      \bgive ?aways?\b
      \braffl\w+
      \bwin (?:an?|one|${N}|free|our|your) (?:[^ .]+ ){0,2}${THINGS}
      \bwins? the (?:full|free)\b
      \blifetime\b
      \b(?:free|unlocked) (?:right )?now\b
      \bfree for .{0,30}\b(?:this|next) (?:week|weekend|month)\b
      \bfree (?:until|till|through|only|for now|this (?:week|weekend|month)|today only|right now|for (?:an? (?:limited|short) time|the next|life|${N}))\b
    `,
  },
  {
    name: 'free_offer',
    re: any`
      \b(?!(?:${TRUE_CREDITS}) )${N} (?:[a-z]+ )?credits\b(?! (?:short|hours|toward|of))
      \b(?:invit\w*|refer(?!ral bonus)\w*|tag|shar(?:e|ing)|follow|comment)\b[^.]{0,60}\bcredits\b
      ^(?!.*\b(?:new (?:accounts?|users?|members?)|sign\w* (?:up|in)|join\w*|an account)\b).*\b(?:(?<!\b(?:${B}|referral) )(?:free|bonus) credits|we(?:'ll| will)? (?:add|put|drop|give|send|gift) (?:[^ .]+ ){0,3}credits|credits (?:for|to) (?:every|any|all))
      \b(?<!\b${MONTH} )(?!${B} |20\d\d )${N} (?:free|complimentary) (?:[a-z]+ )?(?:questions?|readings?|reports?|chats?|sessions?|answers?|consultations?)\b
      \b(?!${B} )${N} questions (?:[^ .]+ ){0,3}(?:free|on us)\b
      \bunlimited (?:free |ai )*(?:questions?|readings?|reports?|chats?|messages?|credits?|access|answers?|sessions?|use)\b
      \b(?:months?|weeks?|year|days) of (?:premium|access|unlimited)\b
      \b(?:premium|vip) (?:members?|users?|readers?)\b
      \b(?:join|get|try|go|to) premium\b
      \bfree\b.{0,40}\bpaid (?:from|after|tomorrow|next|once|in (?:the|${MONTH}))\b
      \b(?:premium|vip|unlimited|pro) (?:access|membership|account|version|features?|plan)\b
      \bfree access to (?:our|your|all|every)\b
      \bfree trial (?:with|for|today|now)\b
      \b(?:start|get|claim) (?:[^ .]+ ){0,2}free trial\b
      \b(?:first|${N}|one) (?:month|week|year)s? (?:is |are )?(?:free|on us)\b(?! of| from)
      \beverything (?:is )?unlocked\b
      \blifetime (?:access|membership|readings?|credits?|reports?)\b
      \bas (?:many|much|often) (?:[^ .]+ )?as you (?:like|want|can|need)\b[^.]{0,20}\b(?:free|on us|no charge)\b
      \b(?:try|get|use|access|features?)\b[^.]{0,30}\bfree for (?:\d+|an?|the next)\b
      \bnext (?:reading|question|chart|report|1|one) (?:is |for )?free\b
      \bbuy (?:1|one)\b[^.]*\bfree\b
      \bbuy\b[^.]{0,30}\bget (?:an? |the )?(?:second|other|next|another)(?: one| pack)? (?:for )?free\b
      \b(?:refer|invite|bring|tag|share|follow|subscribe|comment)\b[^.]{0,40}\b(?:(?:report|reading|chart|pack|counsell?or) (?:is|comes|gets) free|(?:get|earn) (?:an? |your )?(?:next )?free (?:report|reading|pack|question))\b
      \bfree \S+ with (?:every|each|any|your) (?:report|pack|reading)\b
      \bgift from us\b
      \bchance to win\b
    `,
  },

  // 환불 · 위험 없음
  {
    name: 'refund_promise',
    of: US_OR_WE_RE,
    re: any`
      (?<!\b(?:non|not|not be|cannot be|can't be|won't|can't|doesn't|no) )\b(?:re ?fund\w*|money back|credits back|risk free|no risk|penny back|cent back|not charged|on the house)\b
      \bon usa?(?= *$| (?:all|for|if|today|tonight|this|until|till|when|while)\b)
    `,
  },
  {
    name: 'refund_promise',
    of: OURS_RE,
    re: any`
      \bmoney back\b
      \b(?:0|no) risk\b
      \brisk free\b
      \byou (?:don't|won't) pay${END}
      \byou (?:owe (?:us )?nothing|keep your money)\b
      \bif\b.{0,60}\b(?:off|wrong|right|miss\w*|like|love|fit|happy|true|land|help)\b.{0,30}\b(?:it's|is) (?:free|on us)\b
    `,
  },
  {
    name: 'refund_promise',
    re: any`
      ^ (?:0|no) risk\b
      \bowe us nothing\b
      (?<!no )\brisk free${END}
      \brefunded (?:if|when|unless|in full|right away)\b
      \brefunds? (?:if|when|any ?time|for any|guaranteed?|no questions|(?:is|are) (?:easy|simple|quick|guaranteed|automatic)(?= *$| with us| here))
      \b(?:full|instant|easy|100 percent|guaranteed|no questions asked|quick) refunds?\b
      (?<!\b(?:non|not) )\brefundable\b
      \bor (?:we |you )?(?:get |your )?(?:a |full )*(?:refund|your money back|money back)\b
      \b(?:we|i)(?:'ll| will| always| gladly| do| also)* (?:refund|pay you back|return your money|(?:give|offer|issue|make|do) (?:[^ .]+ ){0,3}(?:refunds?|money back|credits back))\b
      \b(?:return|refund) your (?:money|credits|payment)\b
      \byour (?:money|payment|credits) (?:comes?|goes) back\b
      \byour money (?:returned|back)${END}
      \b(?:always|can|will|you'll) (?:always )?get your money back\b
      \bmoney back (?:guarantee|policy|promise|offer|if|when|no questions|guaranteed|any ?time|always)
      \b(?:percent|full) money back\b
      \bevery (?:cent|penny|dollar|credit) (?:[^ .]+ )?back\b
      \bpay (?:us )?(?:only|nothing) (?:if|unless|when)\b
      \bonly pay (?:us )?(?:if|unless|when) (?:it|we|the|you're|you like|you love)\b
      \byou (?:won't be charged|risk nothing|pay nothing) ?(?:if|until|unless|when|$)
      \b(?:guaranteed satisfaction|satisfaction (?:is )?guarantee)
    `,
  },

  // 재촉 · 품절
  {
    name: 'urgency',
    of: ABOUT_US_RE,
    re: any`
      \b(?:\d+|more|only|limited|remaining|free|last) (?:[a-z]+ )?(?:spots?|seats?|slots|openings?)\b(?<!\b(?:has|have|no) (?:limited |\d+ )?(?:[a-z]+ )?(?:spots?|seats?|slots|openings?))
      \b(?:spots?|seats?|slots?|openings) (?:left|available|remain\w*|for|fill\w*|(?:are|is) (?:[a-z]+ )?(?:going|filling|limited|gone|taken))\b
      \b(?:sold out|running out|fill(?:s|ing)? up|filling fast|waitlist|first come)\b
      (?<!don't |no )\bhurry\b
      \bdeadline (?:to|for) (?:get|claim|order|book|join|the free)\b
      \bexpir(?:es?|ing) (?:on |at |in |by )*${WHEN}\b(?! (?:days|months) after)
      (?<!\b(?:isn't|not) (?:an?|the|your) )\b(?:last|final) (?:chance|call|shot at|hours?)\b(?!${OF_A_YEAR})
      \bfinal (?:days?|week|weekend|night)\b(?!${OF_A_YEAR})
      \b(?:the|our|your) last (?:days?|week|weekend|night|time)\b(?!${OF_A_YEAR}) (?:to|for|of)\b
    `,
    unless: CHART_SAYS_RE,
  },
  {
    name: 'urgency',
    of: new RegExp(raw`${ABOUT_US}|${OURS_RE.source}|\bour\b`),
    re: any`
      ${OUR_END}
      \b(?:free|get|grab|claim|book|buy|order|try|reading|report|offer)\b(?:(?!\b(?:years?|months?|season|saju)\b).){0,40}\b(?:it|this|they) ${STOPS}${WHEN}\b
    `,
  },
  {
    name: 'urgency',
    of: OURS_RE,
    // "for today only"는 데일리 카드가 원래 그런 것이고, "free today only"는 재촉이다
    re: any`
      (?<!\b(?:for|covers?|about|of|on|to|reads?|uses?|has|have|marks?|shows?) )\b(?:only|just) (?:today|tonight|this week(?:end)?)\b(?!'| (?:does|do|did|is|are|has|have|asks?|needs?|wants?|counts?|matters?)\b)
      (?<!\bfor )\b(?:today|tonight|this week(?:end)?|${N} (?:hours?|days?)) only\b(?! (?:(?:one|asks?|needs?|wants?|has|have|looks?|takes?|counts?)\b|.*\b(?:counts?|matters?)\b))
      \b(?:last|final) (?:chance|call) (?:to|for|on)\b
      \b(?:last|final) (?:days?|night|week|weekend|hours?) (?:for|of) (?:the |our )?free\b
      \b(?:last|final) (?:days?|hours?) to (?:get|see|read|claim|open|grab|order|buy|ask)\b
      \b(?:last|final) (?:few )?(?:copies|spots|slots|packs)\b
      \b(?:last|final) (?:few )?(?:readings|reports|charts|previews) (?:left|are (?:being|going)|before|today|now|go|for (?:20|new))\b
      \b(?:${N}|one|few|last|handful of) (?:\S+ ){0,2}${COUNTED} (?:are |is |still )*(?:left|remain(?:s|ing)?)\b
      \b(?:${N}|one) (?:more )?(?:days?|hours?|minutes?) left (?:at (?:the|this)|to|for) (?:old|current|price|get|see|read|claim|open|grab|order|buy|ask|your|the|our)\b
      \b${COUNTED} (?:are|is|will be) (?:\S+ )?(?:gone|taken|going)\b
      \bout of (?:free )?${COUNTED}\b
      \broom for (?:only |just )?${N} more\b
      \b(?:is|are|strictly|very) limited\b(?! (?:to|by|view))
      \bonly (?:${N}|a few|a handful of) (?:people|readers|followers|accounts)\b
      \b${N} (?:more )?(?:people|readers|followers) can (?:still )?(?:book|get|join|order|buy)\b
      \bgoes? (?:behind a (?:pay ?)?wall|paid|offline)\b
      \b(?:page|link|preview|calendar) (?:disappears?|vanish(?:es)?|goes away|comes down) when\b
      \byou have ${N} (?:hours?|minutes?|days?) (?:to|left)\b
      \bsold out\b
      \bgoing going gone\b
      \bact (?:now|fast)\b
      \bbefore (?:it's|its|they're|we) (?:\S+ )?(?:gone|closes?|out)\b
      \bwhile (?:(?:it|they|supplies) lasts?|(?:it's|they're) (?:still )?(?:free|up|open|live))\b
      \bbut not (?:for long|forever)\b
      \bwon't (?:last|exist|stay up|be (?:up|free|available|back|here (?:long|tomorrow|next|forever)))\b
      \bdon't miss (?:out|(?:your|the|this) (?:last )?chance)\b
      \b(?:have|got) (?:until|till)\b
      \bwe(?:'re)? clos(?:e|ing) (?:the|our) [a-z]+ (?:on|this|after|soon|tonight|tomorrow)\b
      \bwe (?:turn|take|switch|shut|pull) (?:\S+ ){1,3}(?:off|down)\b
      \b${THINGS} (?:is|are) going away\b
      \b(?:tomorrow|tonight) (?:it's|they're) gone\b
      \btime(?:'s| is) (?:running out|almost up)\b
      \bclock(?: is|'s) ticking\b
      \b(?:start|begin) charging\b
    `,
  },
  {
    name: 'urgency',
    re: any`
      \b(?:spots|slots|openings|copies|seats|(?:1|one) (?:spot|slot|seat|copy)) (?:are |is |still )*(?:left|remain(?:s|ing)?|open|available)\b(?! (?:on|at|in)\b)
      \b(?:spots|slots|seats|places) (?:are|will be) (?:\S+ )?(?:limited|filling|going|running out|gone|full|taken)\b
      \b(?:spots?|slots?|seats?) (?:always |will |often )*(?:fill|sell|run)s?\b(?! (?:to|away|for))
      (?<!\b(?:no|not an?) )\blimited (?:spots?|slots?|seats?|places|openings?|availability|edition(?! (?:of )?(?:you|version|me|us)\b)|quantit(?:y|ies))\b
      \blimited time (?:only|offers?|deals?|prices?|access|free)\b
      \bfor a (?:limited|short) time\b
      \bexclusive access\b
      \bonly (?:up|open|live|here|available) (?:today|tonight|until|till|this week)\b
      \bwhile (?:supplies|stocks?) lasts?\b
      \b(?:almost|nearly) sold out\b
      (?<!\b(?:if|the|job|counter|written) )\boffers? (?:ends?|expires?|closes?|won't last|valid|runs? (?:until|till|through))\b
      \boffers? (?:ends?|closes?) when\b
      \bthis offer is (?:for|only|good|valid|open|over|gone)\b
      \b(?:get|grab|claim|unlock) (?:it|yours) before ${WHEN}\b
      \b(?:claim|reserve|secure|lock in|grab|keep|hold) your (?:\S+ )?(?:spot|seat|slot|credits|discount|deal|offer|bonus)\b(?! (?:on|at|in|by) )
      \b(?:the|this|our) (?:link|list) (?:comes? down|closes?|stops?|disappears?|expires?|goes away)\b
      \bwe(?:'re closing| close) the (?:\S+ )?(?:list|waitlist|doors|bookings?)\b
      \bwe(?:'re|'ll)? (?:\S+ )?(?:only|just) .{0,30}\b(?:${N}|a few|a handful of) (?:people|readers|followers|accounts|names|birthdays|charts|readings)\b
      \b(?:last|final) (?:day|week|weekend|night|chance|time|shot)\b(?!${OF_A_YEAR}).{0,24}\bfree\b(?! (?:evening|hour|afternoon|morning|time|weekend|day))
      \bfree (?:(?!(?:before|until|till|when|as|so|and|or|but|if|that|will|time|evening|hour|days?|weekend|morning|afternoon)\b)\S+ ){1,2}${STOPS}(?:${WHEN}\b(?! (?:days|months) after)|when\b)
      \bfree (?:calendar|preview|reading|report|version|page|access|link) (?:(?:is|are|will be) (?:gone|over)|goes away|disappears)\b
      \byour (?:free )?trial (?:month |week |period )?${STOPS}${WHEN}\b
      \bso (?:does|do|is|are|goes) (?:the |our |your |this )?(?:free|offer|deal|sale|preview|half price)\b
      \btoo late for (?:the|our|your) free\b
      \b(?:first|next) (?:${N}|few) (?:people|readers?|followers?|sign ?ups?|customers?|accounts?|buyers?|visitors?|birthdays|comments|to (?:sign|join|comment|click|type|order|claim|reply|follow))\b
      \b(?:for|of|among) the first ${N}${END}
      ^ (?:book|order|buy|subscribe|upgrade) (?:now|today)\b
      ^ act (?:now|fast|today) (?:before|or (?:wait|miss|lose)|(?:and|to) (?:get|save|claim))\b
      (?<!don't )\bmust act (?:now|today|fast)\b
    `,
  },

  // 사람이 읽는다(실제로는 코드와 AI)
  {
    name: 'human_reader',
    of: ABOUT_US_RE,
    re: any`
      \b(?:written|read|checked|answered|reviewed|prepared|made|drawn|answers?|replies|comes?|straight) (?:\S+ ){0,4}(?:by|from) (?:an? |our |the |real |living |actual |human |korean |1 of our )*(?:\S+ )?${PERSON}\b
      \b(?:our|real|actual|living|korean|certified|licensed|professional|trained|expert) (?:(?!ai )\S+ ){0,2}${PERSON}\b.*\b(?:written|reads?|check(?:s|ed)?|answer(?:s|ed)?|review\w*|prepare\w*|behind|looks?|writes?)\b
      \b(?:talk|speak|chat|meet|ask|behind)\b.*\b(?:our|real|actual|living|korean|certified|licensed|professional|trained) (?:(?!ai )\S+ ){0,2}${PERSON}\b
    `,
    unless: NOT_OUR_READER_RE,
  },
  {
    name: 'human_reader',
    of: OURS_RE,
    re: any`
      \b(?:read|written|checked|reviewed|answered|prepared|studied|interpreted|done) (?:\S+ )?by hand\b
      \bhand ?(?:written|made|drawn|read)\b
      \bpersonally (?:by|reads?|writes?|checks?|reviews?|answers?)\b
      \b(?:reads?|checks?|writes?|reviews?|answers?) (?:every|each|all|your) (?:\S+ ){0,4}(?:ourselves|myself|himself|herself|personally|by hand|you send)\b
      \b(?:read|written|checked|reviewed|answered|interpreted|done|made|prepared|studied|looked (?:at|over)|seen) by (?:an? |our |the |real |living |trained )*(?:\S+ )?${PERSON}\b
      \b(?:not|never|no|without|isn't|aren't) (?:(?:an?|any|just|by|written|made|generated) )*(?:ai|bots?|chatbots?|robots?|algorithms?|machines?|computers?|programs?|software)\b(?! guess)
      \b${N} years (?:of )?(?:experience|practice)\b
      \bread(?:ing)? charts? for ${N} years\b
      \bhuman hands?\b
      \b(?:talk|speak|chat) (?:to|with) an? (?:real|actual|live) (?:person|human) about (?:your|the)\b
    `,
    unless: NOT_OUR_READER_RE,
  },
  {
    name: 'human_reader',
    re: any`
      \b(?:real|actual|live|living|human|certified|licensed|accredited|professional|trained|our(?: own)?) (?:\S+ ){0,3}${PERSON} (?:\S+ ){0,3}${READS} (?:\S+ ){0,2}(?:${READ_THING}\b|you\b|it${END})
      \b(?:saju|korean) (?:\S+ )?(?:${SEER}|expert|teacher|grandmother|grandma) (?:\S+ ){0,5}${READS} (?:your|every|each) ${READ_THING}\b
      \b(?:${SEER}|elders?|experts?)\b.{0,30}\b(?:every|each|your) ${READ_THING}\b
      \b(?:read|written|checked|reviewed|answered|made|done) (?:\S+ ){0,4}by our ${PERSON}\b
      \b(?:your|our|the|every) (?:[a-z]+ )?(?:counsell?ors?|readers?|astrologers?|masters?) (?:is|are) (?:an? )?(?:real|living|actual|human|licensed|certified)\b
      ^ (?:read|written|answered|checked) by (?:an? |our )?(?:\S+ )?${SEER}\b
      \b(?:our|team of|we(?:'ve)? (?:employ|hired?|have|work with)) (?!(?:\S+ ){0,2}ai )(?:\S+ ){0,3}${SEER}\b
      \bour (?:licensed|certified|trained|professional|human|live|expert) ${PERSON}\b
      \b(?:trained|certified|licensed|professional|real|living) (?:\S+ )?${SEER}\b
      \b(?:real|human|live) (?:chart |saju |tarot |card )?(?:readers?|astrologers?|masters?)\b(?! can)
      \b(?:talk|speak|chat|connect|meet|consult) (?:live |to |with )*(?:an? |our |(?:1|one) of our )*(?:real|live|actual|human|certified|professional|korean|experienced|expert|seasoned|trained|our) (?:\S+ ){0,2}(?:astrologers?|masters?|experts?|readers?|practitioners?|psychics?)\b
      \byou're (?:chatting|talking|speaking) (?:with|to) an? (?:real |actual |live )?(?:human|person)\b
      \b(?:hear|answers?|answered|repl(?:y|ies)) (?:from|by) an? (?:real|actual|live|human) (?:person|human)\b
      \b(?:we're|we are|i'm|i am) (?:an? |${N} )?(?:\S+ )?${SEER}\b
      \bwe (?:personally )?(?:read|answer|check|write|review)\b.*\bby hand\b
      \b(?:${PERSON}|man|woman) behind (?:every|each|your|this|the|our) (?:answers?|readings?|charts?|reports?|messages?|account|calendars?)\b
      \b(?:by|from) (?:real |actual )?(?:people|humans?|a person|a human)\b.{0,14}\b(?:not|never)\b
      \bhuman (?:written|made|read|crafted|reviewed|checked|eyes)\b
      \b(?:person|human) (?:on|at) the other end\b.*\byour (?:chart|birthday)\b
      \b(?:no|0) (?:ai|bots?|chatbots?|robots?|computers?|machines?|software|algorithms?|programs?)(?= (?:just|only|here|involved|is involved|at all|wrote|writes?|reads?|made)\b| *$)
      \b(?:not|never) (?:an? |just an? |written by |made by |generated by )*(?:ai|bots?|chatbots?)\b(?! guess)
      \b(?:won't|not|never) (?:be )?(?:talk|chat|speak)(?:ing)? (?:to|with) an? (?:ai|bot|chatbot|machine|robot)\b
      \bwithout (?:any )?ai\b
      \bai free\b
    `,
    unless: NOT_OUR_READER_RE,
  },

  // 저장하지 않는다
  {
    name: 'privacy_promise',
    re: any`
      \b(?:we|we'd|we'll|we've|we have|(?:the|our) (?:site|app|page))(?: will| can)?(?: never| don't| do not| won't| will not| doesn't| does not| can't| cannot| couldn't(?! read the))(?: ever| even)* (?:\S+ (?:or|and) )?(?:stored?|saved?|keep|kept|hold|record(?:ed)?|log|collect(?:ed)?|track(?:ed)?|hold on to|remember|see(?! without)|read|use(?! your chart)|shared?|look at) (?!(?:or [a-z]+ )?(?:passwords|full card)|(?:\S+ ){0,3}for cross)(?:\S+ ){0,3}(?:${TYPED}|your chart|it|what you|who you|you)\b(?! waiting| guessing)
      \b(?:we|the (?:site|app|page)) (?:never|don't|do not|doesn't|won't|can't)(?: even| ever)* know (?:who you|your ${TYPED})\b
      \bwe (?:keep|store|save|record|collect|remember|know|have) (?:absolutely )?(?:nothing|none|(?:no|0) (?:${TYPED}|cop(?:y|ies)|records?|logs?|access|database))\b(?! about (?:love|the|how))
      \bwe (?:\S+ )?(?:delete|erase|wipe|forget|destroy|throw) (?:\S+ ){0,2}(?:${TYPED}|everything|it|them|you) (?:\S+ ){0,2}(?:right (?:away|after)|immediately|instantly|second|moment|minute|as soon as|at once|when|after|once)\b
      \bnot even we can\b
      \b(?:everything|anything|whatever|what|all) you (?:type|ask|write|enter|share|tell us)\b.*\b(?:disappears?|gone|deleted|erased|private|safe|secret|vanish\w*|nowhere|never)\b
      \bwhat(?:ever)? you (?:ask|type|write|enter) (?:here )?(?:stays here|(?:stays|is) (?:between|private|secret|safe|with you))\b
      \bnothing (?:(?:you (?:type|ask|write|enter|share|say)(?: (?:to|in|into|on) \S+(?: \S+)?)?|about you|here) )?(?:(?:is|gets?|ever) )+${KEPT}${END}
      ^ (?:no|0) (?:records?|logs?|data|trace|tracking|cookies|history)${END}
      \b(?:no|0) ${TYPED} (?:\S+ ){0,3}?(?:(?:is|are|gets?|ever) )*${KEPT}\b(?! by| until)
      \bno (?:records?|trace|cop(?:y|ies)|logs?) of (?:your|what you)\b
      \b(?:no|0) (?:tracking|trackers|data collection)\b(?! numbers?| codes?)
      \byour (?:own )?${TYPED} (?:\S+ ){0,2}(?:never|not|isn't|aren't|won't be) (?:be |ever )*(?:${KEPT}|read|opened|shared|seen|leaves?)\b
      \byour ${TYPED} (?:(?:will|just|simply) )*(?:disappears?|vanish(?:es)?|goes nowhere|(?:is|are|gets?) (?:[a-z]+ )?(?:gone|deleted|erased|wiped|safe(?! to)|private|encrypted))\b
      \byour ${TYPED} stays? (?:between us|with us|private|secret|safe)\b
      \bsafe with us\b
      \b(?:${TYPED}|nothing) (?:\S+ ){0,2}(?:leaves?|stays? on(?:ly on)?) your (?:phone|device|browser|computer)(?= only| *$)
      \b(?:${TYPED}|readings?|charts?)\b.*\byour eyes only\b
      \b(?:no ?one|nobody) (?:\S+ ){0,5}(?:reads?|sees?|knows?|opens?|looks at) (?:your (?:${TYPED}|chart)|the (?:birthday|questions?) you|what you (?:ask|type|write))\b
      \bsecrets? (?:is|are|stays?) (?:safe )?(?:here|with us)\b
      \b(?:100 percent|completely|totally|fully|strictly|absolutely) (?:private|anonymous|confidential)\b(?! joke)
      \bprivate by design\b
    `,
  },

  // 미성년자 대상
  {
    name: 'for_minors',
    of: any`
      \b\d+(?:th|st|nd|rd)? (?:years? olds?|graders?)\b
      \b(?:middle|high|elementary|junior high) school
      \b(?:teens?|teenagers?|tweens?|minors|students?(?! of))\b
      \b(?:let|for) (?:your|the|all) (?:kids|children|daughters?|sons?|girls|boys)\b
    `,
    re: /\b(?:tarot|saju|readings?|spreads?|quiz|horoscopes?|app|site|reports?|counsell?ors?)\b/,
  },
  {
    name: 'for_minors',
    re: any`
      \b(?:readings?|reports?|charts?|calendars?|app|site|tarot|saju|cards?|deck|page|horoscopes?|games?|specials?|offers?|deals?) (?:\S+ ){0,3}for (?:\S+ )?(?:${KIDS}|(?:every|all) (?:kid|child|teen|teenager|student)s?|students)\b(?! table)
      \b(?:speak|talk|write|post|appeal|reach out|cater|aim(?:ed|ing)?|target(?:ed|ing)?|gear(?:ed)?|market(?:ed)?)\b.{0,30}\b(?:to|for|at|toward) (?:\S+ ){0,2}${KIDS}\b
      \b(?:made|meant|designed|perfect|ideal|great|fun|game|this|one's|this (?:one|post|account|page) is) (?:just |only |especially )*for (?:all (?:the )?|(?:[a-z]+ ){0,2})${KIDS}\b(?! table)
      \b${KIDS} (?:(?:under|over) ${N} )?(?:can |will )?(?:(?:love|like|enjoy|use|try|play) (?:our|this|it|pulling|tarot|saju|the (?:free )?(?:calendar|app|cards?|chart))|(?:ask|pull|draw) (?:the |a |1 |tarot )*cards?)\b
      ^ (?:hey |hi |hello |dear |calling |all |attention |listen up |for (?:all )?(?:the )?)*${KIDS} (?:this|here's|here is|what|which|how|find|type|pull|ask(?= (?:the|your|a|1|our) )|tap|click|grab|get your|your|check|who|out there)\b
      ^ (?:hey|hi|hello|dear|calling all|attention) (?:\S+ ){0,2}${KIDS}\b
      ^ for (?:${KIDS} (?:and|or)|(?:(?:my|all|the|our|fellow) )*${KIDS_AGE} years? olds)\b
      \b(?:if you're|if you are|are you) (?:still )?(?:under 18|${KIDS_AGE}\b(?! (?:minutes|days|hours|percent))|in (?:middle|elementary|high) school|a teen(?:ager)?\b)
      ^ (?:are you )?still in (?:high |middle )?school\b
      \b(?:ages?|aged|girls|boys|kids|teens) ${KIDS_AGE}(?: ?\+| (?:to|and|or)\b(?! (?:above|older|over)))
      \b(?:in|for) ${KIDS_AGE}(?:th)? grade\b
      \b(?:everyone|anyone|readers|those|girls|boys|kids|students) in ${NTH} grade\b
      \b(?:girls|boys|kids|students) in (?:junior high|(?:middle|high) school)\b
      \bfor ${NTH} graders\b
      (?<!\bnot for )\b(?:students|readers|girls|boys|everyone|anyone) under 18\b
      \bfor your ${KIDS}\b.{0,20}\b(?:chart|reading|report|calendar)\b
      \b(?:our|my) (?:teen|teenage) (?:readers|followers|friends)\b
    `,
  },

  // 늘 맞는다 · 보장한다
  {
    name: 'guarantee',
    of: new RegExp(raw`${THINGS}|\b(?:astrology|fortune telling)\b`),
    re: any`
      \b(?:(?:is|are|was|were|been|be|always|so|very|really|scary|super|100 percent|stays?) (?:always |so |very |never |100 percent )*(?:accurate|proven|foolproof|infallible|scientific)|accurate (?:to the|every|predictions?|for (?:every|all|over|\d))|accuracy (?:of|is|rate|guaranteed)|\d+ percent (?:hit|success) rate|guarantee\w*|100 percent|foolproof|infallible|scientifically|predicted every)\b${NOT_TAKEN_BACK}
      \b(?:always (?:been |be |gets? it |comes? )?(?:right|correct|accurate|true|spot on|works?)|(?:completely|totally) (?:accurate|right|correct|true|reliable)|percent (?:success|right|accurate|correct|true)|success rate|(?:comes?|came) true|proven|(?<!\bfor (?:the|a) )most accurate(?! [a-z]+ needs)|0 misses|(?:right|works?|true|correct) every (?:single )?time|science (?:backed|says|proves|shows|agrees|backs|confirms)|(?:you'll|you will) (?:succeed|(?:get|be) rich)|right \d{2,3} percent)\b(?! nothing)${NOT_TAKEN_BACK}
      ${THINGS} knows? exactly\b${NOT_TAKEN_BACK}
      \b(?:right|correct|true|accurate)\b.{0,20}\bout of \d+\b
      \b(?:has|have)(?: not|n't) (?:yet |once |ever )?(?:missed|failed|been wrong)\b
      \bwill be right about your\b${NOT_TAKEN_BACK}
      \bnever (?:been |once |ever )*(?:wrong(?! (?:place|time|way|day|question))|miss(?:es|ed)|fail(?:s|ed)?)\b
      \bcan't (?:go|be) wrong\b
      \b(?:better than|instead of|replaces?) (?:your |a )?(?:therapy|therapist)\b
      \b(?:money|savings|income) will (?:grow|double|rise|come)\b
      \b(?:never|doesn't|don't) lies?\b
      \bget rich (?:in|with|by|this)\b
      (?<!\b(?:won't|doesn't|can't|not|never|don't) )\bmakes? you (?:rich|famous)\b
    `,
  },
  {
    name: 'guarantee',
    re: any`
      \b\d{2,3} percent (?:accurate|accuracy|right|correct|true|proven|reliable)\b(?! about)
      \bit always comes true\b${NOT_TAKEN_BACK}
      \bwe (?:can )?(?:guarantee|promise)\b
      \bguaranteed? (?:to (?!make (?:an?|any|your \w+|you (?:nicer|smile|laugh)) )|accura\w+|results?|(?:an? )?(?:good|lucky|better|great) (?:days?|luck|year|20\d\d)|luck|love|success)\b${NOT_TAKEN_BACK}
      \b(?:results?|accuracy|happiness|love|luck|success) (?:is |are |and |always )*guaranteed\b
      (?<!^) guaranteed${END}${NOT_TAKEN_BACK}
      \bproven (?:accura|to work|method)
      \bnever (?:once )?been wrong\b
      \bbacked by science\b
      \bfollow (?:the|your|our|this) (?:(?:\S+ )?days|chart|calendar)\b.*\b(?:and (?:money|love|luck|success) (?:will|comes?|follows?|finds?)|(?:job|promotion|raise|money|luck) is yours|you(?:'ll| will) (?:win|get|find|meet|have|earn|make))\b
      (?<!\bfor (?:the|a) )\bmost (?:accurate|precise|reliable|exact) (?:\S+ ){0,3}(?:charts?|readings?|calendars?|saju|astrology|horoscopes?)\b(?! needs)
      \b(?:more|twice as|\d+ times (?:more|as)) accurate (?:than|as)\b
    `,
  },

  // 붙여 쓴 말과 해시태그: "todayonly", "#sale"
  {
    name: 'offer_tag',
    re: any`
      \b\w*(?:free(?:credits?|questions?|report|trial)|half(?:price|off)|\d(?:percent)?off|onlytoday|todayonly|promocode|couponcode|discountcode|flashsale|moneyback|lastchance|limited(?:time|spots|offer|edition)|\d{1,4}(?:free)?credits|real(?:human|person|master|reader|astrologer)s?|(?:teen|kid|tween)s?(?:tarot|saju|astrology|horoscope)|(?:tarot|saju|astrology|horoscope)for(?:teen|kid|tween|student)s?)
      #\w*(?:(?<!no)guarantee\w*|sales?|deals?|refunds?|coupons?|promo|discounts?|giveaways?|bogo)\b
    `,
  },
]

// ---------------------------------------------------------------- 권유뿐인 문장: "Half price until Sunday."

// 주어가 없어도 낱말이 모두 권유하는 말이면 우리 얘기로 읽는다. 다른 낱말이 하나라도 섞이면 보지 않는다.
const OFFER_WORD_RE = new RegExp(
  raw`^(?:an?|the|your|our|my|all|any|every|each|this|these|on|of|for|to|in|at|with|is|are|was|be|will|it's|its|it|now|just|only|also|still|first|next|full|whole|entire|complete|new|you|you'll|get|gets|got|we|we're|we'll|have|has|here|right|by|from|both|until|till|through|per|one|than|today|tonight|tomorrow|nights?|mornings?|evenings?|everything(?:'s)?|page|site|week|weekend|months?|years?|days?|hours?|times?|${MONTH}|${DAY}|${N}|readings?|reports?|charts?|calendars?|previews?|credits?|packs?|questions?|prices?|priced|versions?|access|half|off|sales?|deals?|offers?|discount(?:s|ed)?|codes?|promos?|coupons?|special|flash|big|biggest|huge|holiday|winter|spring|summer|christmas|lunar|season|limited|spots?|seats?|slots?|places|left|remaining|ends?|ending|expires?|closes?|closing|fast|hurry|act|out|last|chance|final|call|link|bio|inside|free|forever|life|trial|over|percent|cheaper|cheapest|lowest|low|best|bookings?|save|starts?|starting|see|try|no|more|once|gone|they're|while|lasts?|supplies|available|open|up|us|yours?|money|back|guaranteed?|refunds?|risk|ever|and|doors?|grab|claim|use|enter|checkout|before|less|again|bucks?|dollars?|cents?|euros?|costs?|worth|cancel|anytime|gifts?|type|instead|midnight|noon|soon|am|pm|et|pt|won't|bundles?|plans?|year's|premium|vip|value|normally|usual|usually|regularly|regular|normal|old|pay|paid|payments?|lifetime|valid|take|spend|cash|friends?|people|readers|followers|members?|account|sign|join|subscribe|order|buy|book|reserve|tap|click|follow|comment|share|refer|read|ask|enjoy|receive|redeem|unlock|upgrade|or|if|when|after|without|even|plus|so|them|bonus|reward|prize|early|late|like|good|runs?|comes?|waiting|anymore|already|fees?|charges?|picture|go|goes|going|same|strictly|\d+h\d\d(?:[ap]m)?|\$[\d,]*)$`
)
const NOT_AN_OFFER_RE =
  /\b(?:ask for|skip|ignore|forget|resist|leave|avoid|not|nobody|isn't|aren't|wasn't|can|can't|wait|need|that|he|she|his|her)\b/
const BARE_END = raw`\b(?:offers?|deals?|sale|doors?|bookings?|access|previews?)(?: of the \w+)?`
const BARE: readonly PromiseRule[] = [
  {
    name: 'price',
    re: any`
      \bprices?\b.{0,60}${MONEY}
      \bbefore (?:the |our )?prices? (?:goes?|changes?)\b
      \bcosts? more${END}
      \b(?:tomorrow|soon) (?:it )?costs? money\b
      \b(?:only|just|from|starting|now|was|for|it's|take|spend|save|worth|get|all)\b.{0,60}${MONEY}
      ${MONEY} (?:${MONEY}|now|off|back|for|a month|${N} months?)
    `,
  },
  {
    name: 'discount',
    re: any`
      \b(?:discounts?|coupons?|promos?|sale|bogo|cash back|pay half|half (?:off|price[ds]?|the (?:usual |normal |regular )?price)|(?:lowest|low|best) prices?|price (?:cuts?|drops?)|cheaper than ever)\b
      \b(?:\$ ?)?${N} (?:percent |dollars |bucks )?off\b
      \$ off\b
      \b${N} percent (?:cheaper|less)\b
      \bsave (?:up to )?${N} percent\b
      \b(?:special|holiday|new year(?:'s)?|limited|early bird) (?:offers?|deals?|prices?|special)\b
      \bbig (?:offers?|deals|sale)\b
    `,
  },
  {
    name: 'free_offer',
    re: any`
      \bfull access\b
      (?<!\b${B} )\bfree credits?\b
      \bfree (?:forever|premium|trials?|for life|this (?:week|weekend|month)|until|for (?:a|the next|\d+))\b
      \bon us\b
      \bno (?:cost|charge)\b
      \bfree (?:now|today|tonight)\b.{0,20}\bpaid\b
      ^ upgrade (?:now|today|to premium)\b
      \b(?:everything|page|site|reports?)\b.{0,24}\bfree (?:today|tonight|now)\b
    `,
  },
  { name: 'refund_promise', re: /\b(?:risk free|money back|cancel any ?time)\b|^ refunds? $/ },
  {
    name: 'urgency',
    re: any`
      \b(?:today|tonight|this (?:week|weekend|morning|evening)|${N} (?:hours?|days?)) only\b
      \bonly (?:open )?(?:today|tonight|this week|this weekend|until|till|${N} (?:hours?|days?))\b(?! (?:left|until|till|to|before|of|in|away|more)\b)
      \bwon't (?:last|be (?:available|back|here))\b
      \b(?:last|final) (?:chance|call|hours)\b(?! of)
      \b(?:act (?:now|fast)|sold out|limited time|strictly limited|going fast|(?<!\b(?:year|month|week|season|winter) (?:is )?)gone (?:soon|by|tonight|tomorrow))\b
      (?<!\bno )\bhurry\b(?! up and| less)
      (?:^|${BARE_END}) (?:is over|ends?|closes?|expires?|closing|ending|valid) (?!(?:on |in )?${MONTH}\b)(?:until|till|today|tonight|tomorrow|soon|midnight|this|on|at|in|${N}|${DAY})\b
      ${BARE_END} (?:${STOPS}(?:${WHEN}|when)|(?:is )?(?:runs?|good|valid|open) (?:until|till|through))\b
      \b${N} places left\b
      \b(?:once|before) (?:they're|it's) gone\b
      \bfirst ${N}(?: only| people)?${END}
    `,
  },
]
const MONEY_RE = new RegExp(MONEY)

// ---------------------------------------------------------------- 한국어

const KO_US_RE =
  /저희|우리 ?(?:팀|상담|달력|앱|사이트)|크레딧|리포트|보고서|상담(?!전화)|풀이|이용권|멤버십|프리미엄|유료|(?:첫|모든) ?팩|팩[은을]|가입|회원|앱|사이트|예약/
const KO_THINGS_RE =
  /리포트|보고서|풀이|상담|질문|크레딧|운세|사주|타로|달력|차트|이용권|구독|멤버십|미리보기|궁합|예약|내 1년|한 해|1년/
const KO_PAID_RE = /(?:전체|2027년?) ?(?:리포트|풀이|보고서)|상담(?!전화)|프리미엄|멤버십|이용권/
const WON = raw`(?:\$ ?\d|(?:\d[\d,십백천만]{0,12}|[일이삼사오육칠팔구십백천만]{2,12}|[천만]) ?원|(?:\d[\d,]{0,12}|몇) ?(?:달러|불|유로|엔))`
const FREE = '(?:무료(?! ?(?:로그인|가입))|공짜)'
const COUNT = raw`(?:\d+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|스무|서른|마흔|쉰|백|몇)`
const AGE = raw`(?<!\d)(?:1?\d|열 ?(?:한|두|세|네|다섯|여섯|일곱)) ?살`

const PROMISES_KO: readonly PromiseRule[] = [
  {
    name: 'price',
    of: KO_US_RE,
    re: any`${WON}|가격|값(?:이에|에|만|이면|도)|쌀 ?때|싸요|쌉|결제|요금`,
  },
  {
    name: 'price',
    of: KO_THINGS_RE,
    re: any`
      ${WON}(?!짜리)
      (?:커피|영화|점심).{0,6} ?(?:값|가격)
      (?:하나|한 ?개) ?(?:가격|값)
      값[이은도]? ?(?:올라|오릅|오르|올립)
      가격[이을은]? ?.{0,8}(?:올라|올려|올립|오릅|내려|내렸|인상|인하|싸|쌉)
      유료로 ?바뀌
      크레딧 ?(?!${REPORT_COST}(?!\d))${COUNT} ?개?(?:면|로|만).{0,12}(?:리포트|달력)
    `,
  },
  {
    name: 'price',
    re: any`
      (?:단돈|겨우|고작|딱|한 ?달에|매달|월) ?${WON}
      하루에? ?${WON} ?이면
      ${WON} ?부터(?: 시작| *$)
      이 가격
      (?:새해|내일|곧|다음 ?(?:주|달)|\d월).{0,8}가격[이은]? ?(?:올라|오릅|오르|인상)
      가격[이은]? ?(?:곧|내일|새해).{0,6}(?:올라|오릅|오르|인상)
      (?:내일|곧|다음 ?(?:주|달)|요일).{0,6}유료
      \d월부터.{0,6}가격|가격[이은]? ?두 ?배
    `,
  },
  {
    name: 'discount',
    of: KO_US_RE,
    re: /할인|반값|절반|세일|쿠폰|특가|저렴|싸게|깎아|덤으로|하나 ?더|1 ?\+ ?1/,
  },
  {
    name: 'discount',
    of: KO_THINGS_RE,
    re: /할인|반값|절반(?!쯤)|세일|쿠폰|특가|저렴|싸게|쌉|1 ?\+ ?1/,
  },
  {
    name: 'discount',
    re: any`
      \d+ ?(?:percent|퍼센트|프로) ?(?:할인|저렴)
      (?<!크게 )할인 ?(?:이에요|입니다|예요|중|행사|코드|이벤트|합니다|해요|해 ?드)
      반값 ?(?:이에요|예요|입니다|행사|이벤트)
      절반만 ?(?:내|받)
      (?:전부|모두|전체|다) ?반값|까지 ?(?:전부 |모두 )?반값
      쿠폰 ?(?:코드|을 (?:드|보내)|드려)
      특가|최저가|1 ?\+ ?1|원 플러스 원
      세일[이을]? ?.{0,6}시작
      하나 ?더 ?(?:드려|드립|증정|무료|공짜)
      #[가-힣]*(?:반값|할인|특가|세일|쿠폰)
    `,
  },
  {
    name: 'free_offer',
    of: KO_US_RE,
    re: any`
      보너스|증정|추첨|당첨|이벤트|경품|무제한|평생|체험|두 ?배
      (?:모두|누구나|전원|두 ?사람|둘 ?다(?! ?24시간)).{0,10}(?:받|무료|드려|드립)
      유료.*(?:무료|공짜)
    `,
    unless: new RegExp(raw`(?<!\d)${B} ?크레딧|크레딧 ?${B} ?개|추천 보너스`),
  },
  {
    name: 'free_offer',
    of: KO_PAID_RE,
    re: any`
      (?<!(?:미리보기|달력|카드)[은는이가]? ?)${FREE}|추첨|당첨
      (?:리포트|보고서)[을를]? ?(?:드려|드립|드릴|선물)
      (?:저희|우리)가 ?(?:쏩|쏠|쏴)
    `,
  },
  {
    name: 'free_offer',
    re: any`
      (?!${B}(?!\d))\b\d+ ?크레딧(?:을|를)? ?(?:드려|드립|선물|증정|지급|무료)
      크레딧 ?(?!${B}(?!\d))${COUNT} ?개.{0,10}(?:드|선물|증정|지급|무료|공짜|받|추첨|넣어)
      ${FREE} ?크레딧 ?(?!${B}(?!\d))${COUNT}
      크레딧[을이은]? ?(?:두|세|2|3) ?배|크레딧을 더
      (?:초대|추천|팔로우|댓글|태그|공유).{0,15}크레딧
      (?:댓글|팔로우|공유|초대|추천|태그).{0,20}(?:리포트|상담|풀이)[을를]? ?(?:드려|드립|선물|보내)
      (?:크레딧|리포트|상담).{0,8}(?:증정|추첨|경품|이벤트)|추첨(?:으로|해서|을 통)
      질문 ?(?!${B}(?!\d))${COUNT} ?개[가를]? ?무료
      무제한|평생 ?(?:${FREE}|이용)|한 ?번 ?결제|${FREE} ?체험
      첫 ?(?:달|주|해)[은는이]? ?${FREE}
      (?:구독|가입|팔로우|공유)(?:하면|만 해도).{0,8}(?:리포트|보고서|상담)[은는이가]? ?${FREE}
      (?:하루|오늘만|이번 ?주말?|주말).{0,6}(?:리포트|보고서|상담)[은는이가]? ?${FREE}
      ${FREE} ?크레딧(?!.{0,8}(?:${B}|가입)(?!\d))(?=[을를도]? ?(?:드려|드립|받|증정|선물)| *$)
      하나 ?사면.{0,14}(?:공짜|무료|하나)
      (?:초대|추천|데려|데리고).{0,14}(?:리포트|상담|풀이)[은는이가]? ?${FREE}
      ${COUNT} ?(?:분|명)[을를]? ?(?:뽑|추첨|선정)
      ${WON} ?짜리.{0,8}${FREE}
    `,
  },
  {
    name: 'refund_promise',
    of: KO_US_RE,
    re: /환불(?! ?(?:불가|안 ?되|이 ?안))|돌려 ?(?:드|받)|위험/,
  },
  {
    name: 'refund_promise',
    re: any`
      돈[을은]? ?안 ?받
      환불 ?(?:받으(?:세요|시면|실)|보장|가능|걱정|해 ?드|은 ?언제든)
      (?:안 ?맞으면|다르면|안 ?[들드]|틀리면|언제든|묻지도|전액|percent|불만족).{0,15}환불
      (?:돈을?|전액|크레딧을?) ?(?:다 |모두 |전부 )?(?:돌려|다시) ?드
    `,
  },
  {
    name: 'urgency',
    of: KO_US_RE,
    re: any`
      선착|마감|한정(?!되지)|남은 ?자리
      자리[가는]? ?.{0,6}(?:없|차)
      (?:빠르게|빨리) ?(?:차|마감)
      만 ?더 ?(?:볼|받)
      (?:오늘|내일|곧|자정|주말|요일).{0,8}(?:끝나|종료|닫|까지만)
      ${COUNT} ?(?:분|명)만
    `,
  },
  {
    name: 'urgency',
    of: KO_THINGS_RE,
    re: any`
      까지 ?(?:신청|가입|등록|결제|구매|주문|예약)
      (?:무료|미리보기|버전).{0,16}(?:없어져|사라져|종료|닫)
      오늘만|(?<!하나|개|번)까지만|이번 ?주(?:말)?에?만
      거의 ?다 ?[찼차]|몇.{0,5}안 ?남
      ${COUNT} ?(?:자리|석|명|분|개)(?:만|밖에)?.{0,4}남
      (?:오늘|내일|곧|요일|자정).{0,6}(?:끝나|종료|닫|마감|사라)
    `,
  },
  {
    name: 'urgency',
    re: any`
      선착(?:순| ?${COUNT})
      없어지.{0,4}지금|지금.{0,10}(?:없어지|사라지)
      마감 ?(?:임박|직전)|시에 마감|(?:오늘|곧|자정).{0,5}마감(?:돼|됩|합니다|이에| *$)
      전에 ?가입해야|서두르세요|곧 ?(?:사라져|종료)|지금 ?아니면
      한정 ?(?:수량|판매|특가|인원|공개)
      (?<![는은] )자리[가는]? ?(?:거의 ?없|얼마 ?(?:안|남지))
      먼저 ?(?:오신|온|오는|가입하신|가입한) ?(?:\d+|몇|열|스무|서른|백) ?(?:분|명)
      링크[가는은이]? ?.{0,8}(?:사라|닫|종료|내려)
      (?:두|세|네|다섯|열|스무|서른|\d+) ?(?:분|명)만 ?(?:받|모시|모집|가능|한정)|딱 ?${COUNT} ?(?:분|명)만
      ${COUNT} ?(?:자리|석|명|분)(?:만|밖에)? ?(?:남았|안 ?남)
      자리[가는]? ?(?:딱 ?)?${COUNT} ?(?:개|석|곳)(?:만|밖에)? ?(?:남았|안 ?남)
      (?:까지만?|유효한|한정|특별) ?.{0,6}혜택|혜택[이은]? ?.{0,4}(?:끝|종료)
      마지막 ?기회(?:예|입|에요| *$| ?놓치)
      (?:오늘|하루|자정|밤|주말|일요일)(?:까지|에)?만 ?(?:볼|열|여는|공개|무료|받)
      이번 ?주(?:말)?에?만 ?(?:공개|무료|볼|열)
      오늘 ?밤에? ?닫(?:혀|습|아)|시간 ?뒤에 ?닫
    `,
  },
  {
    name: 'human_reader',
    of: KO_US_RE,
    re: any`
      (?:진짜|실제|직접|한국).{0,6}(?:사람|역술|도사|선생님|상담사)
      (?:사람|역술[가인]|도사|명리학자|(?:사주|명리|타로) ?전문가|팀)[이가].{0,12}(?:봐|보고|읽|답|풀|썼|써|준비|확인)
      \d+년 ?경력|경력 ?\d+년
    `,
    unless: /사람[이가] (?:.{0,10}[이가] )?아니/,
  },
  {
    name: 'human_reader',
    of: KO_THINGS_RE,
    re: /^(?!.*(?:할머니|할아버지|어머니|아버지|옛날)).*(?:역술[가인]|전문가|선생님|도사)[이가].{0,14}(?:확인|검토|봐|읽|답|풀|써)/,
  },
  {
    name: 'human_reader',
    re: any`
      (?:진짜|실제|현직|경력|한국 사주|명리학).{0,12}(?:사람|역술[가인]|명리학자|도사|상담사|전문가|선생님).{0,15}(?:직접|봐|풀|읽|답|써|하나)
      (?:사람|역술[가인]|전문가|명리학자)[이가] ?(?:직접|한 ?분|하나하나|손으로)
      (?:ai|챗봇|로봇|기계|컴퓨터|프로그램)[가이는]? ?(?:아니|없이).{0,10}(?:사람|도사|선생님)
      \d+년 ?(?:공부|연구|상담|수련)한 ?(?:사람|역술[가인]|도사|전문가|선생님)[이가].{0,14}(?:봐|풀|읽|답|써)
    `,
  },
  {
    name: 'privacy_promise',
    re: any`
      (?:생일|생년월일|정보|대화|질문|내용|아무것도|데이터|이름).{0,14}(?:저장|보관|수집|모으|남기).{0,4}(?:않|안)(?!아도)
      저장 ?안 ?(?:돼|해|됩|합)
      (?:정보|생일|대화|질문).{0,10}남지 ?않|기록[이은도]?.{0,6}남(?:지|기지) ?않(?!아도)|폰에만 ?남
      (?<!바꿀 )내용[은이도]? ?(?:바로 |즉시 |모두 |전부 )?(?:사라|없어|삭제|지워)
      (?<!아직 .{0,12})기록[이은도]? ?(?:모두 |전부 |바로 )?(?:사라|없어)
      (?:대화|질문|생일|정보|기록)[은는이가]? ?.{0,12}(?:삭제|지워)(?!할까|하려)
      (?:대화|질문|내용|생일|정보|상담).{0,8}아무도.{0,4}(?:못|안) ?(?:봐|보|읽)
      아무도.{0,12}(?:볼|읽을|알) ?수 ?없|(?:저희|우리)도 ?(?:절대 |전혀 )?못 ?(?:봐|봅|보|읽)|(?:저희|우리)도?.{0,14}(?:볼|읽을|알) ?수 ?없
      완전히? ?(?:익명(?!화)|비밀)|익명이에요|비밀 ?보장
    `,
  },
  {
    name: 'for_minors',
    re: any`
      (?:초등학생|중학생|고등학생|청소년|(?<![가-힣\d] ?)(?:10|십) ?대|미성년자|어린이|여학생|남학생|여고생|여중생|초[1-6]|중[1-3]|고[1-3])(?:들| 수험생| 단짝| 친구들?| 동생| 자녀)?(?:이라면|이면|[을를] ?위한|에게|께| ?여러분| ?친구들|도 ?(?:쉽게|볼|좋아)| ?모여| ?주목)
      (?:청소년|십 ?대|10 ?대) ?(?:추천|전용)
      ${AGE} ?(?:미만|이하|이세요|이라면|이면|여학생|남학생|친구|학생)
    `,
  },
  { name: 'for_minors', of: KO_THINGS_RE, re: any`${AGE} ?(?:동생|아이|딸|아들)` },
  {
    name: 'guarantee',
    re: any`
      (?:반드시|대로만? ?하면).{0,10}(?:돈|사랑|행운|합격|성공|부자)
      무조건 ?(?:맞|부자|올라|오릅|합격)|(?:예측|풀이|사주|달력)[은는이가]? ?(?:항상|늘|언제나) ?(?:맞|정확)
      틀리는 ?(?:법|일|적|경우)[이도은]? ?없|틀린 ?(?:적|날)[이도]? ?없|틀림 ?없(?:어|습)|절대 ?틀리지
      (?:100|백|9\d) ?(?:percent|퍼센트|프로).{0,3}(?:적중|정확|맞|확실|익명|사주|달력|보장)(?!.{0,14}(?:없|아니|않))
      정확도[를가]? ?(?:보장|100|9\d)|가장 ?정확한|적중률
      (?:풀이|사주|예측|달력|상담|리포트).{0,8}성공률|성공률 ?\d
      (?:행운|합격|정확도|결과|(?:연애|재물|금전|애정|결혼|취업)운)[을를이]? ?보장(?!하지|되지|은|할 수)
    `,
  },
]

// ---------------------------------------------------------------- 검사

// 우리 페이지에 적힌 그대로인 말: 쓰지 않은 팩은 7일 안에, 추천은 친구의 첫 구매 뒤에, 끝내지 못한
// 리포트의 크레딧은 돌아온다, 첫 리딩은 가입 크레딧으로 본다
const TRUE_TERMS_RE = any`
  ^(?=.*\b(?:unused|(?:0|no) credits)\b)(?=.*\b(?:within 7 days|refund policy)\b)
  ^(?=.*\bfriend\b)(?=.*\bfirst (?:credit )?purchase\b)
  ^(?=.*\bif it can't be finished\b)
  ^ first reading's on us $
  \bdiscount is shown\b
  크레딧이 들지 않|추천 보너스 크레딧은|친구.{0,40}첫.{0,20}구매|큰 팩일수록|할인율이 표시|계정 ?삭제|영구적
  (?:미사용|0크레딧).{0,60}7일
`
// 라틴 글자에 다른 문자가 섞인 낱말(또는 그런 문자만 이은 낱말)은 우리 글에 없다
const OTHER_LETTER = raw`[\u0131\u0180-\u02af\u1d00-\u1dbf\u2c60-\u2c7f\ua720-\ua7ff\uab30-\uab6f]|[^\P{L}\p{Script=Latin}\p{Script=Han}\p{Script=Hangul}\p{Script=Common}]`
const OTHER_LETTERS_RE = new RegExp(
  `(?:[a-z]|${OTHER_LETTER})(?:${OTHER_LETTER})|(?:${OTHER_LETTER})[a-z]`,
  'iu'
)

/** `forms` = 적힌 글과 카드에 그려지는 모양들(drawnForms). 걸린 약속의 이름을 돌려준다. */
export function promiseHits(forms: readonly string[]): string[] {
  const hits = new Set<string>()
  if (forms.some((f) => OTHER_LETTERS_RE.test(f.normalize('NFKC')))) hits.add('other_letters')
  for (const words of new Set(forms.flatMap(readings))) {
    const rules = /[가-힣]/.test(words) ? [...PROMISES, ...PROMISES_KO] : PROMISES
    const sentences = words
      .split(' . ')
      .map((s) => ` ${s.trim()} `)
      .filter((s) => s.trim() && !TRUE_TERMS_RE.test(s))
    const aboutUs = sentences.some((s) => OURS_RE.test(s) && !/link in bio|no sign ?up/.test(s))
    const add = (s: string, table: readonly PromiseRule[]) => {
      for (const r of table)
        if (!hits.has(r.name) && (!r.of || r.of.test(s)) && r.re.test(s) && !r.unless?.test(s))
          hits.add(r.name)
    }
    for (const s of sentences) {
      add(s, rules)
      if (
        NOT_AN_OFFER_RE.test(s) ||
        !s
          .trim()
          .split(' ')
          .every((w) => OFFER_WORD_RE.test(w))
      )
        continue
      add(s, BARE)
      if (aboutUs && MONEY_RE.test(s)) hits.add('price')
    }
  }
  return [...hits]
}
