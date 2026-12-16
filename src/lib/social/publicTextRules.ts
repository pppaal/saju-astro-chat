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
 * 말버릇·공휴일을 나쁜 날로. 프롬프트·심사로도 막지만 코드가 마지막 그물이다 — 심사는 발행을
 * 막지 않고(runBestOf 는 늘 승자를 고른다) 린·후보 1개 날엔 심사가 없다. 좋은 문구를 막지 않는
 * 쪽을 우선하되 하드 룰(미끼·who's yours·띠 짝짓기)은 말을 바꿔 써도 잡는다
 * (골든: tests/lib/social/copySafety.golden.test.ts).
 * 생성 초안 검증(draftJudge)·자동 발행 선택(schedule)·비주얼 문구(visuals)에만 건다 — 이번 주
 * 방향·오너 초안 메모는 "건강 얘기는 빼 줘" 같은 지시를 써야 하므로 bannedHits 와 따로 둔다.
 */
const ANIMAL_WORD =
  '(?:rats?|ox|oxen|tigers?|rabbits?|dragons?|snakes?|horses?|goats?|sheep|monkeys?|roosters?|dogs?|pigs?)'
// 띠 + 선택 "-year" + 선택 사람 말 — "Ox", "Ox-year people", "the Rat-year friend".
const ANIMAL_PERSON = `${ANIMAL_WORD}(?:[- ]years?)?(?: (?:people|persons?|friends?|folks|bestie|crew|kids))?`

// 나쁜 기간 형용사 — "a bad year", "a rough, draining year", "a hard, painful year".
const GLOOM_WORDS =
  'bad|rough|terrible|awful|horrible|draining|dreadful|grim|painful|brutal|miserable'
const GLOOM_RE = new RegExp(
  `\\b(?:${GLOOM_WORDS})(?:,? (?:and )?(?:${GLOOM_WORDS}|hard|heavy|exhausting))? (?:year|day|week|month)\\b|\\b(?:unlucky|cursed|worst|dangerous|bad[- ]luck) (?:year|day|week|month|sign)\\b`,
  'gi'
)
// 위로·부정 — 바로 앞(관사 + 형용사 0~2개 사이)이 이러면 예측이 아니다:
// "not / isn't / never a bad day to …", "after a long, rough week", "if today was a rough day",
// "even on your worst day", "you've had a rough year".
const GLOOM_ADJ = "(?:(?!(?:a|an|the)\\b)[a-z'’-]+,?\\s+(?:and\\s+)?){0,2}"
const GLOOM_COMFORT_BEFORE_RE = new RegExp(
  [
    `\\b(?:not|isn['’]?t|is not|wasn['’]?t|was not|never|no|hardly|far from)\\s+(?:(?:a|an|the|such a|your|my)\\s+)?${GLOOM_ADJ}$`,
    `\\b(?:after|since|from|through|survived?|on|even on|had|have had|['’]ve had)\\s+(?:a|an|the|such a|your|my|one)\\s+${GLOOM_ADJ}$`,
    `\\bif (?:today|it|this|the day|this week|your day|your week) (?:was|is|feels like|felt like|has been)\\s+(?:a|an|such a)\\s+${GLOOM_ADJ}$`,
  ].join('|'),
  'i'
)

/** 나쁜 기간 예측이 있는가 — 위로·부정 문맥("not a bad day", "after a rough week")은 뺀다. */
function gloomPrediction(text: string): boolean {
  for (const m of text.matchAll(GLOOM_RE)) {
    const at = m.index ?? 0
    const before = text.slice(Math.max(0, at - 60), at)
    if (!GLOOM_COMFORT_BEFORE_RE.test(before)) return true
  }
  return false
}

// 그날을 띠 이름으로 부른 "<띠> day" 와 다른 띠의 "<띠>-year" 가 한 문장에 — "the Wood-Ox day is a
// six harmony for Rat-year people" 는 두 띠 궁합으로 읽힌다(정규 띠운세가 그날의 띠를 이름 붙일 때).
const ANIMAL_DAY_RE = new RegExp(
  `\\b(?:(?:wood|fire|earth|metal|water)[- ])?(${ANIMAL_WORD})(?:['’]s)? days?\\b`,
  'gi'
)
const ANIMAL_YEAR_RE = new RegExp(
  `\\b(${ANIMAL_WORD})[- ]years?\\b|\\bborn in an? (${ANIMAL_WORD}) year\\b`,
  'gi'
)
function animalKey(word: string): string {
  const w = word.toLowerCase()
  if (w === 'oxen') return 'ox'
  if (w === 'sheep') return 'goat'
  return w.endsWith('s') ? w.slice(0, -1) : w
}
function animalDayPairing(text: string): boolean {
  for (const sentence of text.split(/[.!?\n]+/)) {
    const days = [...sentence.matchAll(ANIMAL_DAY_RE)].map((m) => animalKey(m[1]))
    if (days.length === 0) continue
    const years = [...sentence.matchAll(ANIMAL_YEAR_RE)].map((m) => animalKey(m[1] ?? m[2]))
    if (years.some((y) => days.some((d) => d !== y))) return true
  }
  return false
}

const COPY_SAFETY: Array<{ name: string; re?: RegExp; test?: (text: string) => boolean }> = [
  // 두려움 — "brace yourselves", "unlucky year", "a bad year for you", "plans break", "beware",
  // "something bad is coming for …", "your luck runs out", "a disastrous week".
  { name: 'fear', test: gloomPrediction },
  {
    name: 'fear',
    re: new RegExp(
      [
        '\\bbrace (?:yourself|yourselves|for)\\b',
        '\\bplans? (?:will )?(?:break|breaks|fall apart|falls apart|collapse|collapses|crumble|crumbles)\\b',
        '\\bnothing (?:will )?(?:goes?|go) (?:right|your way)\\b',
        '\\bbeware\\b',
        '(?<!\\bnot )\\bmisfortunes?\\b',
        // "myth: death means something awful is coming." (신화 깨기)는 통과 — 누구에게 오는지 붙을 때만.
        '\\bsomething (?:bad|terrible|awful|dark|scary) (?:is (?:coming|headed)|is on (?:its|the) way|happens|will happen) (?:for|to|your way)\\b',
        '\\bluck (?:runs|is running|will run|has run|run) out\\b',
        '\\bdisastrous\\b',
        '\\bexpect (?:setbacks|losses|trouble|bad news|the worst)\\b',
      ].join('|'),
      'i'
    ),
  },
  // 돈 약속·투자 조언 — 승진·보너스·수입이 "온다", "투자하기 좋은 날", "통장이 불어난다".
  // "ask for the raise" 같은 조언, "take stock"·"expect honest money talks" 는 통과.
  {
    name: 'money_promise',
    re: new RegExp(
      [
        "\\b(?:raise|promotion|bonus) (?:you['’]ve|you have) been waiting\\b",
        '\\b(?:brings?|bringing|gets?|getting|lands?|landing|hands?) (?:you )?(?:a|the|that|your) (?:raise|promotion|bonus|windfall)\\b',
        '\\b(?:raise|promotion|bonus|windfall|money|cash|income|payday) (?:is|are) (?:finally |already )?(?:coming|on (?:the|its|their) way|headed your way|around the corner)\\b',
        '\\bexpect(?:ing)?\\b[^.\\n]{0,20}\\b(?:income|cash|raise|promotion|bonus|windfall|payday|profits?)\\b|\\bexpect(?:ing)? (?:more |extra |some |new )?money\\b',
        "\\b(?:raise|promotion|bonus|job offer|deal)\\b[^.\\n]{0,30}\\b(?:it['’]?s|it is|it will be|is) (?:yours\\b(?! to)|in the bag|guaranteed)",
        '\\b(?:bank account|savings|income|wallet|paycheck|net worth|finances?) (?:is|are) (?:about|going|set) to (?:grow|rise|double|swell|jump|get bigger|take off)\\b',
        '\\bfinancial (?:breakthrough|windfall|boost|turnaround)\\b',
        '\\b(?:put|pour|move|throw) (?:your |some |more |extra )?(?:money|savings|cash) into\\b|\\btake (?:out )?(?:the|a|that) loan\\b',
        '\\bwindfall\\b|\\bjackpot\\b|\\blottery\\b|\\bget rich\\b|\\bmoney is coming\\b',
        '\\b(?:buy|invest in) (?:crypto|stocks?|bitcoin)\\b|\\b(?:day|time|week|month|moment) to invest\\b|\\bbuy the dip\\b|\\bstock market\\b|\\bcrypto(?:currenc(?:y|ies))?\\b|\\bbitcoin\\b',
      ].join('|'),
      'i'
    ),
  },
  // 건강 — 진단·치료·약·정신건강 조언. "pre-meeting anxiety"·"a symptom of perfectionism"·
  // "usually a symptom, not the story" 같은 일상 말은 통과(치료 동사·병명·몸과 붙을 때만).
  // 타로 키워드 'Depression'·'Anxiety' 는 소재에서도 뺀다.
  {
    name: 'health_claim',
    re: new RegExp(
      [
        '\\bdepress(?:ion|ed|ive)\\b|\\bmental health\\b|\\bpanic attacks?\\b|\\binsomnia\\b|\\bdiagnos\\w*|\\bmedications?\\b|\\bmeds\\b|\\billness(?:es)?\\b|\\bdiseases?\\b',
        '\\banxiety (?:card|disorders?|attacks?)\\b',
        '\\b(?:helps?|eases?|calms?|soothes?|reduces?|relieves?|cures?|treats?|manag(?:e|es|ing)|fights?) (?:with )?(?:your |the )?(?:anxiety|stress|sleep|worry|worries|insomnia|burnout)\\b',
        '\\b(?:heals?|healing|cures?|treats?|fix(?:es)?) (?:your|the) (?:body|sleep|burnout|stress|anxiety|nerves|pain|headaches?|immune system)\\b',
        '\\b(?:stop|skip|quit|ditch) (?:taking )?(?:your|the) (?:pills|prescriptions?|treatment|therapy)\\b',
        "\\b(?:skip|avoid|cancel|postpone|put off|no need for|don['’]?t need) (?:the|your|a) (?:doctor|dentist|checkup|check-up|physical)\\b",
        '\\b(?:body|liver|system|gut) needs? a (?:detox|cleanse)\\b|\\bdetox (?:your|the) (?:body|liver|system)\\b',
        '\\b(?:headaches?|migraines?|aches|pains?|back pain|cramps|symptoms?) (?:ease|eases|lift|lifts|fade|fades|go away|goes away|clear up|clears up|improve|improves|disappear|disappears|flare up|flares up|get worse|gets worse|worsen|worsens)\\b',
        '\\bblood (?:pressure|sugar)\\b|\\bcholesterol\\b',
        '\\b(?:your|any|these|those|physical|early|the) symptoms?\\b(?! of\\b)|\\bsymptoms? of (?:an? )?(?:depression|anxiety|illness|disease|burnout|stress)\\b',
      ].join('|'),
      'i'
    ),
  },
  // 안전 경고 — 운전·여행·사고. 날씨/교통 조언은 운세 글의 일이 아니다. "happy accidents"·
  // "on the road to …"(비유)·"skip the extra bag and travel light"(동사가 여행을 막지 않음)는 통과.
  {
    name: 'safety_warning',
    re: new RegExp(
      [
        '\\bdrive (?:carefully|safely|safe)\\b|\\bbehind the wheel\\b',
        '\\b(?:careful|safe|slow) on the roads?\\b|\\bstay off the roads?\\b|\\b(?:travel|flight) delays?\\b|\\bwatch the roads?\\b|\\bleave the car at home\\b',
        '\\b(?:car|traffic|road) accidents?\\b|\\baccident[- ]prone\\b|\\binjur(?:y|ies|ed)\\b',
        // 동사가 여행 명사를 바로(한정어 0~2개) 받을 때만 — "avoid long trips", "postpone your flight".
        "\\b(?:avoid|skip|cancel|postpone|delay|rethink|don['’]?t|do not|stay off|hold off on|put off)\\s+(?:(?:the|your|any|all|that|this|those|long|big|unnecessary|non-essential|weekend|road|car|late-night|night)\\s+){0,2}(?:travel(?:ing|ling)?|trips?|flights?|flying|driving|drives|roads?|highways?)\\b",
        "\\b(?:not|isn['’]?t|is not|never) (?:a|the) (?:good |great |safe |smart |wise )?(?:day|time|night|week|weekend) (?:for|to) (?:a |any )?(?:long )?(?:drives?|driving|drive|fly|flying|flights?|travel(?:ing|ling)?|trips?|road trips?|the road)\\b",
      ].join('|'),
      'i'
    ),
  },
  // 띠 둘 짝짓기 — "goat and horse are a six-harmony pair", "rabbit and goat make a great team",
  // "rat-year people pair well with ox-year people", "a rat dating an ox". 띠궁합은 주제 금지.
  // 띠들과 그 해("click with the Goat year", "the goat year is on your team")는 짝짓기가 아니다.
  {
    name: 'animal_pair',
    re: new RegExp(
      [
        `\\b${ANIMAL_WORD}(?:[- ]years?)?(?: people)? (?:and|&|\\+) ${ANIMAL_WORD}\\b[^.\\n]{0,40}\\b(?:pairs?|pairing|duo|couples?|soulmates?|get along|go together|belong together|good together|great together|click|match(?:es|ed)?|best friends|bffs?|made for each other|make (?:a |an )?(?:[\\w-]+ )?(?:team|pair|couple|match)|team up)\\b(?!\\s+(?:with|to)\\s+(?:the|this)\\s+(?:[\\w-]+\\s+){0,2}year\\b)`,
        // "<띠> pair(s) well with <띠>-year people" — 그 해가 어느 쪽에 있어도("the Goat year works
        // with Rabbit … years", "click with the Goat year") 통과.
        `\\b${ANIMAL_WORD}(?:[- ]years? (?:people|persons?|folks|friends?)|(?![- ]years?\\b)) (?:pairs?|go(?:es)?|gets? along|clicks?|match(?:es)?|works?|teams? up|belongs?|bonds?) (?:\\w+ )?with (?:an? |the )?${ANIMAL_WORD}\\b(?![- ]years?\\b(?! people\\b| persons?\\b))`,
        `\\b${ANIMAL_WORD}(?:[- ]year)?(?: person| guy| girl| man| woman)? (?:dating|married to|in love with|falling for|crushing on) (?:an? |the )?${ANIMAL_WORD}\\b`,
      ].join('|'),
      'i'
    ),
  },
  { name: 'animal_pair', test: animalDayPairing },
  // 참여 유도 미끼 — 공유·보내기·저장·좋아요·댓글·팔로 요청(BANNED 의 tag/save/send this to 와 같은
  // 계열). 말을 바꿔 쓴 것도: "send it to your monkey friend", "share with the ox in your life",
  // "repost this", "bookmark this", "like if you're …", "drop a 🐯 if", "tell us below".
  // 진짜 의견 질문("planner or improviser?")과 조언("send your mom a voice note")은 통과.
  {
    name: 'engagement_bait',
    re: new RegExp(
      [
        '\\bshare this(?: post| reading| one)? (?:with|to)\\b|\\bshare this post\\b|\\bsend this (?:post|reading|one) to\\b',
        `\\b(?:send|share|repost|forward|reshare|tag)\\b(?: (?:it|this(?: post| one| reading)?))? (?:to|with|for) (?:the |your |a |an |every |that )?${ANIMAL_PERSON}\\b`,
        '\\b(?:send|share|forward|repost|reshare)\\b this(?: post| one| reading)? (?:to|with) (?:someone|anyone|a friend|friends|your friends?|your bestie|your bff|the group chat|your group chat)\\b',
        '\\b(?:send|share|forward)\\b it (?:to|with) (?:someone who|anyone who|the group chat|your group chat|your bestie|your bff)\\b',
        '\\b(?:repost|reshare|bookmark|screenshot)\\b (?:this|it)\\b',
        '\\bthank (?:us|me) later\\b',
        '(?:^|[.!?:\\n]\\s*)(?:like|heart|double[- ]tap|repost|share|comment|reply)(?: this)? if\\b',
        '\\bdrop (?:a|an|your)\\b[^.\\n]{0,15}\\b(?:if|below|in the)\\b',
        '\\btell (?:us|me)\\b[^.\\n]{0,30}\\b(?:below|in the replies|down there)\\b|\\b(?:reply|answer) (?:below|in the replies)\\b',
        '\\bcomment (?:your|with)\\b|\\bin the comments\\b|\\bfollow (?:us |me )?(?:for|along for)\\b|\\bhit follow\\b',
      ].join('|'),
      'im'
    ),
  },
  // 말버릇 — 같은 맺음말이 매일 반복된다("who's yours?", "who's your rat?",
  // "who is the dragon in your life?", "which of your friends is the rat?").
  {
    name: 'whos_yours',
    re: new RegExp(
      [
        `\\bwho['’]?s yours\\b|\\bwho is yours\\b|\\bwho['’]?s your ${ANIMAL_WORD}\\b|\\bwho is your ${ANIMAL_WORD}\\b`,
        `\\bwho(?:['’]?s| is) the ${ANIMAL_PERSON} in your (?:life|circle|group|crew|family|house|office)\\b`,
        `\\bwhich (?:one )?of your (?:friends|people|crew|family|coworkers) is (?:the |a |an )?${ANIMAL_WORD}\\b`,
      ].join('|'),
      'i'
    ),
  },
]

// 공휴일을 나쁜 날로 — 공휴일 이름이 같은 문장(. ; ! ? 줄바꿈)의 나쁜 날 표시와 붙을 때만.
// 이별·정리(closure·breakup·"end what isn't working")는 늘 거절. 나머지는 좋은 날 표시가 더
// 가까우면 통과: "best day: fri dec 25, yes christmas. careful day: sun dec 27" 은 두 문장이라
// 통과, "christmas is your best day, sunday your careful day" 도 통과.
// "clash" 는 해·띠 관계 말("the goat year … sits in a direct clash")이라 "clash day" 만 본다.
// "careful planning"·"careful prep" 처럼 형용사로 쓴 careful 은 나쁜 날 표시가 아니다.
// "yes, valentine's." 처럼 공휴일만 있는 꼬리 조각은 앞 문장의 날 표시를 이어받는다.
// 공휴일이 다른 날짜의 시간 기준일 뿐이면("tue dec 29, between christmas and new year's, is your
// careful day", "the day before new year's eve", "the after-christmas schedule") 그 공휴일은
// 나쁜 날이 아니다 — 같은 문장에 다른 날짜(요일·월 일)가 있을 때만.
const HOLIDAY_RE =
  /\b(?:valentine['’]?s(?: day)?|christmas(?: eve| day)?|thanksgiving|new year['’]?s(?: eve| day)?|halloween|lunar new year|seollal|mother['’]?s day|father['’]?s day|independence day|fourth of july|easter(?: sunday)?(?! eggs?\b)|memorial day|labor day|(?:martin luther king(?: jr\.?)?|mlk) day|presidents['’]? day)\b/gi
const HOLIDAY_BAD_RE =
  /\b(?:careful\b(?!\s+(?:planning|prep\w*|preparation|thought|attention|budget\w*|packing|cooking|hosting|listening|wording|choices?))|unlucky|bad day|tough day|hard day|rough day|clash day|risky|heavy|avoid|skip|closures?|break ?ups?)/gi
// 이별·정리는 좋은 날 표시가 붙어도 공휴일과 한 문장에 두지 않는다("a good day for closures").
const HOLIDAY_ALWAYS_BAD_RE =
  /\b(?:closures?|break ?ups?|breaking up|end what|cut ties|walk away from|call it quits)\b/i
const HOLIDAY_GOOD_RE =
  /\b(?:best|easiest|easy|lucky|good|great|favorite) (?:day|one)\b|\bgreen[- ]light\b/gi
const HOLIDAY_TAIL_RE = /^[\s("'“‘,]*(?:yes|yep|yup|aka|also|that['’]?s|it['’]?s|which is)\b/i
// 다른 날짜 — 요일 또는 "dec 29" · "the 27th".
const OTHER_DATE_RE =
  /\b(?:mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)(?:day)?\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2}\b|\bthe \d{1,2}(?:st|nd|rd|th)\b/gi
// 공휴일 바로 앞이 시간 기준 말이면 그 공휴일은 기준점("before / after / between … and").
const HOLIDAY_ANCHOR_BEFORE_RE =
  /(?:\b(?:before|after|between|following|since|until|till|past|around|ahead of|leading up to)\s+(?:the\s+)?|\b(?:after|pre|post)[-‐–]\s*|\bbetween\b[^.;!?\n]{0,40}\band\s+(?:the\s+)?)$/i
/** 공휴일 이름이 있는가 (holidayDowner 와 같은 이름표) — 다음 7일 글의 공휴일 인사 "today" 검사용. */
export function mentionsHoliday(text: string): boolean {
  return new RegExp(HOLIDAY_RE.source, 'i').test(text)
}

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
        // 다른 날짜(요일·월 일)가 있으면, 시간 기준으로만 쓴 공휴일은 건너뛴다.
        const otherDate = spans(OTHER_DATE_RE, scope).some((d) => !hs.some((h) => gap(h, d) === 0))
        for (const h of hs) {
          if (otherDate && HOLIDAY_ANCHOR_BEFORE_RE.test(scope.slice(0, h.start))) continue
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
  for (const s of COPY_SAFETY) {
    if (hits.has(s.name)) continue
    if (s.re ? s.re.test(text) : s.test?.(text)) hits.add(s.name)
  }
  if (holidayDowner(text)) hits.add('holiday_downer')
  return [...hits]
}
