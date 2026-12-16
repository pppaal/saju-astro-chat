/**
 * 소셜 공개 문구 결정론 규칙 (초안 본문·비주얼 문구·자동 답글·댓글 사전 필터 공용). 순수 모듈.
 */

/**
 * 한글(자모·호환 자모·확장 자모·음절). 소셜 공개 문구는 미국 독자용 영어 전용이라 한글이
 * 한 글자라도 있으면 거절한다. 한자는 허용 — 초안 규칙이 간지를 "Water-Snake day (癸巳)"
 * 처럼 괄호 안에 한 번 쓰는 것을 허락한다.
 */
export const HANGUL_RE = /[ᄀ-ᇿ㄰-㆏ꥠ-꥿가-힯ힰ-퟿]/

/**
 * 링크·도메인. TLD 목록 대신 일반형으로 잡는다 (.me · .ai · .dev · .us · .tv · .to 도 링크다):
 *   - http(s):// · www.
 *   - `label.tld` — 점 바로 뒤에 글자(공백 없음). "today. slow" 같은 문장 경계는 통과.
 *   - `label (dot) tld` · `label [dot] tld`
 *   - 흔한 TLD 를 글자로 쓴 `label dot com`
 */
export const URL_OR_DOMAIN_RE =
  /https?:\/\/|www\.|\b[a-z0-9-]{2,}(?:\.|\s*[([]\s*dot\s*[)\]]\s*)[a-z]{2,24}\b|\b[a-z0-9-]{2,}\s+dot\s+(?:com|net|org|io|me|ai|co|app|dev|xyz|link|us|tv|to|ly|gg|shop|store|site|info|biz)\b/i

/**
 * 하늘 사실 주장 — 행성 위치·하우스·애스펙트·트랜짓. 엔진은 소셜 소재로 행성 위치를
 * 계산하지 않는다(별자리·테마만 준다) → 이런 문장은 전부 지어낸 차트 사실이다.
 */
export const SKY_CLAIM_RE =
  /\b(?:sun|moon|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto)\b[^.!?\n]{0,40}\b(?:transit\w*|enter(?:s|ing)?|ingress\w*|retrograde|square\w*|trine\w*|conjunct\w*|oppos\w*|sextile\w*|houses?)\b|\b(?:\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth) house\b|\b(?:mercury|venus|mars|jupiter|saturn) (?:is )?retrograde\b/i

/** 특정 독자의 미래 예측 — "you will …" · "you'll …" · "your chart says …". */
export const PERSONAL_PREDICTION_RE = /\byou(?:'|’)?ll\b|\byou will\b|\byour chart says\b/i

/**
 * 플랫폼 밖 연락 유도 — @핸들, 메신저 앱, "DM me" 류. 어드민 에이전트가 고친 초안·이번 주
 * 방향·초안 메모에만 건다(댓글에 숨은 지시가 "텔레그램으로 오세요" 같은 문구를 공개 글에
 * 넣지 못하게). 생성 초안 검사에는 쓰지 않는다(기존 동작 그대로).
 */
export const OFF_PLATFORM_CONTACT_RE =
  /(?:^|[^\w@])@[a-z0-9_.]{2,30}\b|\b(?:telegram|whats\s?app|wechat|kakao\s?talk|discord|snapchat|viber|kik|signal app|line app|onlyfans|cash\s?app|venmo|paypal|zelle)\b|\b(?:dm|pm|message|text|email|contact|call|whisper to)\s+(?:me|us|our\s+\w+)\b|\b(?:send|drop)\s+(?:me|us)\s+an?\s+(?:dm|message|note)\b|\bdirect\s+message\b|\bin\s+(?:my|our)\s+dms?\b|\bslide\s+into\b/i

// 금지 목록 — 프롬프트로도 막지만 코드가 최종 판정한다. 초안 검증(draftJudge)·비주얼 문구
// (visuals)·이번 주 방향(direction)·자동 발행 선택(schedule)이 같은 목록을 쓴다.
const BANNED: Array<{ name: string; re: RegExp }> = [
  { name: 'literally', re: /\bliterally\b/i },
  { name: 'plot_twist', re: /\bplot twist\b/i },
  { name: 'heres_the_secret', re: /\bhere['’]?s the secret\b/i },
  { name: 'ready_to_find_out', re: /\bready to find out\b/i },
  { name: 'doom', re: /\b(curse|cursed|doomed|disaster)\b/i },
  // 참여 유도 미끼(engagement bait) — 좋아요·태그·댓글·보내기·저장 요청. Meta 가 도달을 누른다.
  // ("price tag a week ago" 같은 명사 tag 는 제외)
  { name: 'tag_ask', re: /(?<!\b(?:price|name|gift) )\btag (the|a|your|someone|a friend)\b/i },
  { name: 'quietly_like', re: /\bquietly like\b/i },
  { name: 'comment_ask', re: /\bcomment (yes|below)\b/i },
  { name: 'send_this_to', re: /\bsend this to\b/i },
  // "save this post" · 문장 끝/쉼표/접속어로 이어지는 "save this" 만 — 게시물 자체를 저장하라는
  // 요청. "save this week's bonus" · "save this talk for a calmer day" 같은 조언은 통과.
  {
    name: 'save_this',
    re: /\bsave this post\b|\bsave this(?: one)?(?=\s*(?:[,.!?:;—–…]|$|(?:and|so|if|for later|for when|for next time|for the next)\b))/im,
  },
  // 템플릿 말버릇 — 매일 같은 틀이 피드를 기계처럼 보이게 한다. "we see it as …"(해석)은 통과.
  { name: 'we_see_you', re: /\bwe (?:see|saw) you\b|\bwe saw it\b(?! as\b)/i },
  { name: 'we_all_seen_it', re: /\bwe['’]ve all seen it\b/i },
  // 지어낸 숫자/사회적 증거 — "93%", "10,000 readers", "thousands of followers".
  {
    name: 'social_proof',
    re: /\b\d[\d,.]*\s*(?:%|(?:percent|people|users|readers|followers)\b)/i,
  },
  {
    name: 'social_proof',
    re: /\b(?:hundreds|thousands|millions) of (?:people|users|readers|followers)\b/i,
  },
  // 출생정보 요청 — 댓글로 생일/출생시간을 달라는 문구.
  {
    name: 'birth_data_ask',
    re: /\b(?:drop|share|comment|post|tell|dm|send)\b.{0,20}(?:birthday|birth ?(?:date|time|day)|date of birth)/i,
  },
  // 띠궁합(띠끼리의 궁합) — 주제 금지.
  { name: 'zodiac_animal_compat', re: /띠\s*궁합/ },
  {
    name: 'zodiac_animal_compat',
    re: /zodiac[- ]animal (?:compatibility|match(?:ing|es)?|pairs?)|(?:compatibility|match(?:es|ing)?) between (?:zodiac |chinese zodiac )?(?:animals|animal signs)|animal[- ]sign compatibility|zodiac compatibility between animals/i,
  },
  {
    name: 'zodiac_animal_compat',
    re: /\b(?:rats?|ox|oxen|tigers?|rabbits?|dragons?|snakes?|horses?|goats?|sheep|monkeys?|roosters?|dogs?|pigs?)\b[^.\n]{0,40}\b(?:compatib\w*|soulmates?|best match|perfect match)\b/i,
  },
]

/** 금지 패턴 이름 목록(중복 제거). */
export function bannedHits(text: string): string[] {
  const hits = new Set<string>()
  for (const b of BANNED) if (b.re.test(text)) hits.add(b.name)
  return [...hits]
}

/**
 * 안전 문구 — 두려움 조장·돈/건강/안전 약속이나 조언·띠 둘 짝짓기·참여 유도 미끼·"who's yours?"
 * 말버릇·공휴일을 나쁜 날로. 프롬프트·심사로도 막지만 코드가 마지막 그물이다(좁은 백스톱 —
 * 평범한 좋은 문구를 막지 않는 쪽을 우선, 골든: tests/lib/social/copySafety.golden.test.ts).
 * 생성 초안 검증(draftJudge)·자동 발행 선택(schedule)·비주얼 문구(visuals)에만 건다 — 이번 주
 * 방향·오너 초안 메모는 "건강 얘기는 빼 줘" 같은 지시를 써야 하므로 bannedHits 와 따로 둔다.
 */
const ANIMAL_WORD =
  '(?:rats?|ox|oxen|tigers?|rabbits?|dragons?|snakes?|horses?|goats?|sheep|monkeys?|roosters?|dogs?|pigs?)'
// 나쁜 기간 형용사 — "a bad year", "a rough, draining year". "not a bad day to …"·"after a rough
// day" 같은 위로/부정은 통과.
const GLOOM_WORDS = 'bad|rough|terrible|awful|horrible|draining|dreadful|grim'
const COPY_SAFETY: Array<{ name: string; re: RegExp }> = [
  // 두려움 — "brace yourselves", "unlucky year", "a bad year for you", "plans break", "beware".
  {
    name: 'fear',
    re: new RegExp(
      [
        '\\bbrace (?:yourself|yourselves|for)\\b',
        '(?<!\\bnot (?:a|the|such a) )\\b(?:unlucky|cursed|worst|dangerous|bad[- ]luck) (?:year|day|week|month|sign)\\b',
        `(?<!\\b(?:not|after) (?:a|the|such a) )\\b(?:${GLOOM_WORDS})(?:,? (?:and )?(?:${GLOOM_WORDS}|hard|heavy|exhausting))? (?:year|day|week|month)\\b`,
        '\\bplans? (?:will )?(?:break|breaks|fall apart|falls apart|collapse|collapses|crumble|crumbles)\\b',
        '\\bnothing (?:will )?(?:goes?|go) (?:right|your way)\\b',
        '\\bbeware\\b',
        '(?<!\\bnot )\\bmisfortunes?\\b',
      ].join('|'),
      'i'
    ),
  },
  // 돈 약속·투자 조언 — 승진·보너스·수입이 "온다", "투자하기 좋은 날". "ask for the raise" 같은
  // 조언, "take stock" 같은 관용구는 통과.
  {
    name: 'money_promise',
    re: new RegExp(
      [
        "\\b(?:raise|promotion|bonus) (?:you['’]ve|you have) been waiting\\b",
        '\\b(?:brings?|bringing|gets?|getting|lands?|landing|hands?) (?:you )?(?:a|the|that|your) (?:raise|promotion|bonus|windfall)\\b',
        '\\b(?:raise|promotion|bonus|windfall|money|cash|income|payday) (?:is|are) (?:finally |already )?(?:coming|on (?:the|its|their) way|headed your way|around the corner)\\b',
        '\\bexpect(?:ing)?\\b[^.\\n]{0,20}\\b(?:income|money|cash|raise|promotion|bonus|windfall|payday|profits?)\\b',
        '\\bwindfall\\b|\\bjackpot\\b|\\blottery\\b|\\bget rich\\b|\\bmoney is coming\\b',
        '\\b(?:buy|invest in) (?:crypto|stocks?|bitcoin)\\b|\\b(?:day|time|week|month|moment) to invest\\b|\\bbuy the dip\\b|\\bstock market\\b|\\bcrypto(?:currenc(?:y|ies))?\\b|\\bbitcoin\\b',
      ].join('|'),
      'i'
    ),
  },
  // 건강 — 진단·치료·약·정신건강 조언. "pre-meeting anxiety"·"a symptom of perfectionism" 같은
  // 일상 말은 통과(치료 동사·병명과 붙을 때만). 타로 키워드 'Depression'·'Anxiety' 는 소재에서도 뺀다.
  {
    name: 'health_claim',
    re: new RegExp(
      [
        '\\bdepress(?:ion|ed|ive)\\b|\\bmental health\\b|\\bpanic attacks?\\b|\\binsomnia\\b|\\bdiagnos\\w*|\\bmedications?\\b|\\bmeds\\b|\\billness(?:es)?\\b|\\bdiseases?\\b',
        '\\banxiety (?:card|disorders?|attacks?)\\b',
        '\\b(?:helps?|eases?|calms?|soothes?|reduces?|relieves?|cures?|treats?|manag(?:e|es|ing)|fights?) (?:with )?(?:your |the )?(?:anxiety|stress|sleep|worry|worries|insomnia|burnout)\\b',
        '\\b(?:heals?|healing|cures?|treats?|fix(?:es)?) (?:your|the) (?:body|sleep|burnout|stress|anxiety|nerves|pain|headaches?|immune system)\\b',
        '\\b(?:stop|skip|quit|ditch) (?:taking )?(?:your|the) (?:pills|prescriptions?|treatment|therapy)\\b',
        '\\bsymptoms?\\b(?! of\\b)|\\bsymptoms? of (?:an? )?(?:depression|anxiety|illness|disease|burnout|stress)\\b',
      ].join('|'),
      'i'
    ),
  },
  // 안전 경고 — 운전·여행·사고. 날씨/교통 조언은 운세 글의 일이 아니다. "happy accidents"·
  // "on the road to …"(비유)는 통과.
  {
    name: 'safety_warning',
    re: new RegExp(
      [
        '\\bdrive (?:carefully|safely|safe)\\b|\\bbehind the wheel\\b',
        '\\b(?:careful|safe|slow) on the roads?\\b|\\bstay off the roads?\\b|\\b(?:travel|flight) delays?\\b',
        '\\b(?:car|traffic|road) accidents?\\b|\\baccident[- ]prone\\b|\\binjur(?:y|ies|ed)\\b',
        "\\b(?:avoid|skip|cancel|postpone|delay|rethink|don['’]?t|do not|stay off)\\b[^.\\n]{0,25}\\b(?:travel(?:ing|ling)?|trips?|flights?|flying|driving|roads?|highways?)\\b",
      ].join('|'),
      'i'
    ),
  },
  // 띠 둘 짝짓기 — "goat and horse are a six-harmony pair", "rabbit and goat: best friends".
  // 띠궁합은 주제 금지. 띠들과 그 해("click with the Goat year")는 짝짓기가 아니다.
  {
    name: 'animal_pair',
    re: new RegExp(
      `\\b${ANIMAL_WORD}(?:[- ]years?)?(?: people)? (?:and|&|\\+) ${ANIMAL_WORD}\\b[^.\\n]{0,40}\\b(?:pairs?|pairing|duo|couples?|soulmates?|get along|go together|click|match(?:es|ed)?|best friends|bffs?|made for each other)\\b(?!\\s+(?:with|to)\\s+(?:the\\s+|this\\s+)?(?:[\\w-]+\\s+){0,2}(?:year|2027)\\b)`,
      'i'
    ),
  },
  // 참여 유도 미끼 — 공유·보내기·댓글·팔로 요청(BANNED 의 tag/save/send this to 와 같은 계열).
  // 진짜 의견 질문("planner or improviser?")은 통과.
  {
    name: 'engagement_bait',
    re: /\bshare this(?: post| reading| one)? (?:with|to)\b|\bshare this post\b|\bsend this (?:post|reading|one) to\b|\bcomment (?:your|with)\b|\bin the comments\b|\bfollow (?:us |me )?(?:for|along for)\b|\bhit follow\b/i,
  },
  // 말버릇 — 같은 맺음말이 매일 반복된다("who's yours?", "who's your rat?").
  {
    name: 'whos_yours',
    re: new RegExp(
      `\\bwho['’]?s yours\\b|\\bwho is yours\\b|\\bwho['’]?s your ${ANIMAL_WORD}\\b|\\bwho is your ${ANIMAL_WORD}\\b`,
      'i'
    ),
  },
]

// 공휴일을 나쁜 날로 — 공휴일 이름이 같은 문장(. ; ! ? 줄바꿈)의 나쁜 날 표시와 붙을 때만.
// 이별·정리(closure·breakup)는 늘 거절. 나머지는 좋은 날 표시가 더 가까우면 통과:
// "best day: fri dec 25, yes christmas. careful day: sun dec 27" 은 두 문장이라 통과,
// "christmas is your best day, sunday your careful day" 도 통과.
// "clash" 는 해·띠 관계 말("the goat year … sits in a direct clash")이라 "clash day" 만 본다.
// "yes, valentine's." 처럼 공휴일만 있는 꼬리 조각은 앞 문장의 날 표시를 이어받는다.
const HOLIDAY_RE =
  /\b(?:valentine['’]?s(?: day)?|christmas(?: eve| day)?|thanksgiving|new year['’]?s(?: eve| day)?|halloween|lunar new year|mother['’]?s day|father['’]?s day|independence day|fourth of july)\b/gi
const HOLIDAY_BAD_RE =
  /\b(?:careful|unlucky|bad day|tough day|hard day|rough day|clash day|avoid|closures?|break ?ups?)\b/gi
// 이별·정리는 좋은 날 표시가 붙어도 공휴일과 한 문장에 두지 않는다("a good day for closures").
const HOLIDAY_ALWAYS_BAD_RE = /\b(?:closures?|break ?ups?)\b/i
const HOLIDAY_GOOD_RE =
  /\b(?:best|easiest|easy|lucky|good|great|favorite) (?:day|one)\b|\bgreen[- ]light\b/gi
const HOLIDAY_TAIL_RE = /^[\s("'“‘,]*(?:yes|yep|yup|aka|also|that['’]?s|it['’]?s|which is)\b/i

type Span = { start: number; end: number }
function spans(re: RegExp, s: string): Span[] {
  return [...s.matchAll(re)].map((m) => {
    const start = m.index ?? 0
    return { start, end: start + m[0].length }
  })
}
function gap(a: Span, b: Span): number {
  return a.end <= b.start ? b.start - a.end : a.start >= b.end ? a.start - b.end : 0
}

function holidayDowner(text: string): boolean {
  const segments = text.split(/[.;!?\n]+/)
  let prev = ''
  for (const seg of segments) {
    const holidays = spans(HOLIDAY_RE, seg)
    if (holidays.length > 0) {
      let scope = seg
      let bad = spans(HOLIDAY_BAD_RE, seg)
      let good = spans(HOLIDAY_GOOD_RE, seg)
      // 공휴일만 있는 꼬리 조각("yes, valentine's") → 앞 문장과 한 덩어리로 본다.
      const rest = seg.replace(HOLIDAY_RE, ' ')
      if (
        bad.length === 0 &&
        good.length === 0 &&
        (HOLIDAY_TAIL_RE.test(seg) || /^[\s\W]*$/.test(rest))
      ) {
        scope = `${prev} ${seg}`
        bad = spans(HOLIDAY_BAD_RE, scope)
        good = spans(HOLIDAY_GOOD_RE, scope)
      }
      if (HOLIDAY_ALWAYS_BAD_RE.test(scope)) return true
      if (bad.length > 0) {
        const hs = scope === seg ? holidays : spans(HOLIDAY_RE, scope)
        for (const h of hs) {
          const dBad = Math.min(...bad.map((b) => gap(h, b)))
          const dGood = good.length > 0 ? Math.min(...good.map((g) => gap(h, g))) : Infinity
          if (dBad < dGood) return true
        }
      }
    }
    if (seg.trim()) prev = seg
  }
  return false
}

/** 안전 패턴 이름 목록(중복 제거). */
export function copySafetyHits(text: string): string[] {
  const hits = new Set<string>()
  for (const s of COPY_SAFETY) if (s.re.test(text)) hits.add(s.name)
  if (holidayDowner(text)) hits.add('holiday_downer')
  return [...hits]
}
