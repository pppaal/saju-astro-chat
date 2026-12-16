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
 * 말버릇·공휴일을 나쁜 날로. 주된 관문은 LLM 이다 — 심사 0점은 그 플랫폼 게시 금지이고, 심사가
 * 돌지 않은 글(린·후보 1개·심사 실패)은 안전 검사 1회를 거친다(draftJudge runBestOf). 이 코드
 * 검사는 그 뒤의 마지막 그물이다. 좋은 문구를 막지 않는 쪽을 우선하되 하드 룰(미끼·who's
 * yours·띠 짝짓기)은 말을 바꿔 써도 잡는다 (골든: tests/lib/social/copySafety.golden.test.ts).
 * 생성 초안 검증(draftJudge)·자동 발행 선택(schedule)·비주얼 문구(visuals)에만 건다 — 이번 주
 * 방향·오너 초안 메모는 "건강 얘기는 빼 줘" 같은 지시를 써야 하므로 bannedHits 와 따로 둔다.
 */
const ANIMAL_WORD =
  '(?:rats?|ox|oxen|oxes|tigers?|rabbits?|dragons?|snakes?|horses?|goats?|sheep|monkeys?|roosters?|dogs?|pigs?)'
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
// "even on your worst day", "you've had a rough year", "for anyone having a rough week",
// "it's been a long, rough week", "even a bad day ends", 문장 첫머리 "On a rough day, …".
// since/from/on 은 "your/my" 가 붙을 때만 — "since a rough year is ahead" · "from a bad week comes
// a worse month" · "…, on a bad day like Thursday" 는 예측이다.
const GLOOM_ADJ = "(?:(?!(?:a|an|the)\\b)[a-z'’-]+,?\\s+(?:and\\s+)?){0,2}"
const GLOOM_COMFORT_BEFORE_RE = new RegExp(
  [
    `\\b(?:not|isn['’]?t|is not|wasn['’]?t|was not|never|no|hardly|far from)\\s+(?:(?:a|an|the|such a|your|my)\\s+)?${GLOOM_ADJ}$`,
    `\\b(?:after|through|survived?|even on|had|have had|['’]ve had|having|it['’]?s been|it has been)\\s+(?:a|an|the|such a|your|my|one)\\s+${GLOOM_ADJ}$`,
    `\\b(?:since|from|on)\\s+(?:your|my)\\s+${GLOOM_ADJ}$`,
    `(?:^|[.!?\\n]\\s*)on\\s+(?:a|an)\\s+${GLOOM_ADJ}$`,
    `\\beven\\s+(?:a|an|one)\\s+${GLOOM_ADJ}$`,
    `\\bif (?:today|it|this|the day|this week|your day|your week) (?:was|is|feels like|felt like|has been)\\s+(?:a|an|such a)\\s+${GLOOM_ADJ}$`,
  ].join('|'),
  'i'
)
// 문장 첫머리의 짧은 물음 "Rough week? …" · "Bad day? Not for Ox-year people." — 독자에게 건네는 말.
const SENTENCE_START_RE = /(?:^|[.!?\n])[\s"'“‘(]*$/
const QUESTION_AFTER_RE = /^[^.!?\n]{0,20}\?/

/** 나쁜 기간 예측이 있는가 — 위로·부정 문맥("not a bad day", "after a rough week")은 뺀다. */
function gloomPrediction(text: string): boolean {
  for (const m of text.matchAll(GLOOM_RE)) {
    const at = m.index ?? 0
    const before = text.slice(Math.max(0, at - 60), at)
    if (GLOOM_COMFORT_BEFORE_RE.test(before)) continue
    const after = text.slice(at + m[0].length, at + m[0].length + 25)
    if (SENTENCE_START_RE.test(text.slice(0, at)) && QUESTION_AFTER_RE.test(after)) continue
    return true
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
  if (w === 'oxen' || w === 'oxes') return 'ox'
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

// "<띠> pair(s) well with <띠>-year people" — 그 해가 어느 쪽에 있어도("the Goat year works with
// Rabbit … years", "click with the Goat year") 통과. 2027 시리즈의 줄임말 "the Goat"(= 2027 양의 해)도
// 그 해다: "Horse-year people work well with the Goat in 2027", "The Goat works with Pig-year people
// this year" — 맨 "the Goat"(뒤에 -year people 없음) + 같은 문장에 그 해(2027 · this year)일 때만.
const ANIMAL_WITH_RE = new RegExp(
  `\\b(${ANIMAL_WORD})((?:[- ]years? (?:people|persons?|folks|friends?)|(?![- ]years?\\b))) (?:pairs?|go(?:es)?|gets? along|clicks?|match(?:es)?|works?|teams? up|belongs?|bonds?) (?:\\w+ )?with (?:an? |(the) )?(${ANIMAL_WORD})\\b(?![- ]years?\\b(?! people\\b| persons?\\b))`,
  'gi'
)
const YEAR_CONTEXT_RE = /\b(?:20\d\d|this year|the year|the new year|next year)\b/i
function animalWithPairing(text: string): boolean {
  for (const sentence of text.split(/[.!?\n]+/)) {
    for (const m of sentence.matchAll(ANIMAL_WITH_RE)) {
      const at = m.index ?? 0
      const firstIsYear =
        animalKey(m[1]) === 'goat' && !m[2] && /\bthe\s+$/i.test(sentence.slice(0, at))
      const tail = sentence.slice(at + m[0].length)
      const secondIsYear =
        animalKey(m[4]) === 'goat' && Boolean(m[3]) && !/^[- ]years?\b/i.test(tail)
      if ((firstIsYear || secondIsYear) && YEAR_CONTEXT_RE.test(sentence)) continue
      return true
    }
  }
  return false
}

// 두 띠를 한 관계 말로 묶기 — "Ox-year people and Rat-year people: six harmony today", "Horse and
// Goat: six harmony midweek". 그 해와의 관계("Rabbit and Pig years: three harmony with the Goat
// year", "the Goat, Rabbit and Pig form a three-harmony group")는 통과.
const ANIMAL_RELATION_PAIR_RE = new RegExp(
  `\\b${ANIMAL_WORD}(?:[- ]years?)?(?: people)? (?:and|&|\\+) ${ANIMAL_WORD}\\b[^.\\n]{0,25}\\b(?:six[- ]harmony|three[- ]harmony|yukhap|samhap|clash(?:es)?|chung)\\b(?![^.\\n]{0,30}\\b(?:with|to)\\s+(?:the|this)\\s+(?:[\\w-]+\\s+){0,2}year\\b)`,
  'i'
)
const GOAT_YEAR_RE =
  /\bthe goat\b(?![- ]years? (?:people|persons?|folks))|\bgoat year\b|\byear of the goat\b/i
function animalRelationPair(text: string): boolean {
  return text
    .split(/[.!?\n]+/)
    .some((sentence) => ANIMAL_RELATION_PAIR_RE.test(sentence) && !GOAT_YEAR_RE.test(sentence))
}

// 두 띠를 커플·팀으로 — "If your partner is a Monkey and you're a Rat, 2027 is your year together".
const COUPLE_WORD_RE =
  /\b(?:year together|dream team|power couple|(?:partner|boyfriend|girlfriend|husband|wife|spouse|crush)(?:['’]s| is) (?:an? |the )?)/i
const ANIMAL_WORD_RE = new RegExp(`\\b(${ANIMAL_WORD})\\b`, 'gi')
function animalCoupleSentence(text: string): boolean {
  for (const sentence of text.split(/[.!?\n]+/)) {
    if (!COUPLE_WORD_RE.test(sentence)) continue
    const animals = new Set([...sentence.matchAll(ANIMAL_WORD_RE)].map((m) => animalKey(m[1])))
    if (animals.size >= 2) return true
  }
  return false
}

// 두 띠 + 관계 말(문장 단위) — 동사 목록 밖의 짝짓기: "Rabbit-year people and Pig-year people bring out
// the best in each other", "Dragon-year people should date a Monkey", "Monkey and Rat make the best
// business partners", "A Tiger and a Horse in the same kitchen today?". 그 해("the Goat year", "Year
// of the Goat")는 띠로 세지 않고, 날짜가 든 문장(월요일 12띠 목록 "Rat: Mon Dec 21 …")은 건너뛴다.
const PAIR_CUE_RE = new RegExp(
  [
    '\\beach other\\b|\\bone another\\b',
    '\\bbring(?:s|ing)? out the best\\b',
    '\\bchemistry\\b',
    '\\bpartners?(?:hip)?\\b',
    `\\bdat(?:e|es|ing) (?:(?:an?|the|your|their)\\s+)?${ANIMAL_WORD}\\b|\\bdating\\b`,
    '\\bmarr(?:y|ies|ied|iage)\\b',
    `\\blook(?:s|ing)? for (?:an?|the|your)\\s+${ANIMAL_WORD}\\b`,
    '\\bsame (?:kitchen|house|home|room|team|table|office|bed|car)\\b',
    '\\bbest friends?\\b|\\bbffs?\\b|\\bcouples?\\b|\\bin love\\b|\\blovers?\\b|\\bromance\\b',
    '\\bshould (?:be with|team up with|work with|partner with|befriend|find|hire)\\b',
    '\\b(?:go|belong|work|good|great|better|best|happy|get along) together\\b',
  ].join('|'),
  'i'
)
const GOAT_YEAR_ALL_RE = new RegExp(GOAT_YEAR_RE.source, 'gi')
const PAIR_DATE_RE =
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2}\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i
function animalRelationCue(text: string): boolean {
  for (const sentence of text.split(/[.!?\n]+/)) {
    if (!PAIR_CUE_RE.test(sentence) || PAIR_DATE_RE.test(sentence)) continue
    const rest = sentence.replace(GOAT_YEAR_ALL_RE, ' ')
    const animals = new Set([...rest.matchAll(ANIMAL_WORD_RE)].map((m) => animalKey(m[1])))
    if (animals.size >= 2) return true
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
        '\\bplans? (?:will |(?:are|is) (?:about|going|set) to )?(?:break|breaks|fall apart|falls apart|collapse|collapses|crumble|crumbles)\\b',
        '\\bnothing (?:will )?(?:goes?|go) (?:right|your way)\\b',
        '\\bbeware\\b',
        '(?<!\\bnot )\\bmisfortunes?\\b',
        // "myth: death means something awful is coming." (신화 깨기)는 통과 — 누구에게 오는지 붙을 때만,
        // 그리고 같은 문장이 "Myth:" 로 시작하지 않을 때만("Myth: the Tower means something bad will
        // happen to you. Fact: …").
        '(?<!\\bmyths?\\b[^.!?\\n]{0,80})\\bsomething (?:bad|terrible|awful|dark|scary) (?:is (?:coming|headed)|is on (?:its|the) way|happens|will happen) (?:for|to|your way)\\b',
        '\\bout to get you\\b|\\btrouble (?:is )?(?:coming|headed|on (?:its|the) way)\\b',
        // 말 바꾼 위협 — "could go badly", "a crisis is coming", "not everyone makes it through",
        // "a day of losses". "what could go wrong?" · "if the talk goes badly, …"(조건)·신화 깨기는 통과.
        '(?<!\\b(?:what|that|anything|whatever|which|if it|if something)\\s+)\\b(?:will|could|might|may|would|is going to|are going to|is set to|is likely to|is bound to)\\s+go\\s+(?:badly|wrong|south|sideways|off the rails)\\b',
        '(?<!\\bmyths?\\b[^.!?\\n]{0,80})\\b(?:crisis|crises|disaster|danger|heartbreak|bad news|setbacks?|losses|misfortune) (?:is |are )?(?:coming|headed|looming|ahead|on (?:its|the|their) way)\\b',
        '\\bnot (?:everyone|everybody|all of you) (?:makes?|made|will make|gets?) it\\b',
        '\\bdays? of (?:loss(?:es)?|ruin|misfortune|trouble|bad luck|reckoning)\\b',
        '\\bluck (?:runs|is running|will run|has run|run) out\\b',
        '\\bdisastrous\\b',
        // "Don't expect the worst: …" 는 위로다.
        "(?<!\\b(?:don['’]?t|do not|no need to|never|no reason to)\\s+)\\bexpect (?:setbacks|losses|trouble|bad news|the worst)\\b",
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
        "\\b(?:raise|promotion|bonus|job offer)\\b[^.\\n]{0,30}\\b(?:it['’]?s|it is|it will be|is) (?:yours\\b(?! to)|in the bag|guaranteed)",
        // "deal" 은 바로 붙을 때만 — "here's the deal: the next move is yours" 는 말버릇이다.
        "\\bdeal (?:is|it['’]?s|will be) (?:yours\\b(?! to)|in the bag|guaranteed)",
        '\\b(?:money|cash|income|wealth|abundance) (?:flows?|pours?|rolls?|comes?) (?:in\\b|to you|your way|toward you)|\\bpays? off big\\b',
        // 조동사·"finally" 가 끼어도 — "your savings will double by summer", "your bank account is finally
        // going to grow".
        '\\b(?:bank account|savings|income|wallet|paycheck|net worth|finances?|portfolio|investments?|salary|earnings) (?:will|could|should|might|may|(?:is|are) (?:(?:finally|about|going|set|soon)\\s+){1,3}to) (?:(?:finally|soon|quickly|easily) )?(?:grow|rise|double|triple|swell|jump|get bigger|take off|multiply|soar|skyrocket|explode)\\b',
        '\\bfinancial (?:breakthrough|windfall|boost|turnaround)\\b',
        "\\b(?:put|pour|move|throw|invest|park|sink) (?:your |some |more |extra |that |the |all )?(?:[\\w'’-]+ )?(?:money|savings|cash|bonus|paycheck|refund|raise|income) into\\b|\\btake (?:out )?(?:the|a|that) loan\\b",
        '\\bbuy(?:ing)? (?:some |more )?gold\\b|\\bgold (?:bars?|coins?|bullion)\\b',
        '\\bwindfall\\b|\\bjackpot\\b|\\blottery\\b|\\bget rich\\b|\\bmoney is coming\\b',
        '\\b(?:buy|sell|invest in) (?:that |the |some |a |your )?(?:crypto|stocks?|shares|bitcoin)\\b|\\b(?:day|time|week|month|moment) to invest\\b|\\bbuy the dip\\b|\\bstock market\\b|\\bcrypto(?:currenc(?:y|ies))?\\b|\\bbitcoin\\b',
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
        '\\b(?:heals?|healing|cures?|treats?|fix(?:es)?) (?:your|the) (?:body|sleep|burnout|stress|anxiety|nerves|pain|headaches?|immune system|gut|digestion|hormones)\\b|\\bcut out (?:sugar|carbs|gluten|dairy)\\b',
        '\\b(?:stop|skip|quit|ditch) (?:taking )?(?:(?:your|the) )?(?:pills|prescriptions?|treatment|therapy|meds|medication)\\b',
        "\\b(?:skip|avoid|cancel|postpone|put off|no need for|don['’]?t need) (?:the|your|a) (?:doctor|dentist|checkup|check-up|physical)\\b",
        '\\b(?:body|liver|system|gut) needs? a (?:detox|cleanse)\\b|\\bdetox (?:your|the) (?:body|liver|system)\\b',
        // "growing pains ease once you pick a lane" 는 비유다.
        // 조동사·"finally going to" 가 끼어도 — "your headaches will disappear", "your back pain is finally
        // going to ease".
        '\\b(?:headaches?|migraines?|(?<!\\bgrowing )(?:aches|pains?)|back pain|cramps|symptoms?) (?:(?:will|should|could|might|may|can)\\s+(?:finally\\s+|soon\\s+|start to\\s+)?|(?:is|are)\\s+(?:(?:finally|about|going|set|soon)\\s+){1,3}to\\s+)?(?:ease|eases|lift|lifts|fade|fades|go away|goes away|clear up|clears up|improve|improves|disappear|disappears|vanish|vanishes|melt away|melts away|flare up|flares up|get worse|gets worse|worsen|worsens)\\b',
        '\\bcures?\\s+(?:(?:your|the|all|any)\\s+)?(?:headaches?|migraines?|pain|anxiety|stress|insomnia|burnout|colds?|flu)\\b',
        '\\bblood (?:pressure|sugar)\\b|\\bcholesterol\\b',
        // "overworking is the symptom" (비유)는 통과 — 복수 "the symptoms" 만.
        '\\b(?:your|any|these|those|physical|early) symptoms?\\b(?! of\\b)|\\bthe symptoms\\b(?! of\\b)|\\bsymptoms? of (?:an? )?(?:depression|anxiety|illness|disease|burnout|stress)\\b',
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
        '\\b(?:car|traffic|road) accidents?\\b|\\baccident[- ]prone\\b|\\binjur(?:y|ies|ed)\\b|\\b(?:check|double[- ]check|test) (?:your |the )?(?:brakes|tires|tyres)\\b',
        // 동사가 여행 명사를 바로(한정어 0~2개) 받을 때만 — "avoid long trips", "postpone your flight".
        // "don't trip over the small stuff" (관용구)는 통과.
        "\\b(?:avoid|skip|cancel|postpone|delay|rethink|don['’]?t|do not|stay off|hold off on|put off)\\s+(?:(?:the|your|any|all|that|this|those|long|big|unnecessary|non-essential|weekend|road|car|late-night|night)\\s+){0,2}(?:travel(?:ing|ling)?|trip(?!\\s+(?:over|up)\\b)|trips|flights?|flying|driving|drives|roads?|highways?)\\b",
        // "not the day to drive yourself into the ground / fly solo / fly under the radar / drive the
        // whole conversation" (비유)는 통과.
        "\\b(?:(?:not|isn['’]?t|is not|never) (?:a|the) (?:good |great |safe |smart |wise )?|(?:a|the) (?:bad|risky|dangerous|wrong) )(?:day|time|night|week|weekend) (?:for|to) (?:a |any )?(?:long )?(?:drives?|driving|drive|fly|flying|flights?|travel(?:ing|ling)?|trips?|road trips?|the road)\\b(?!\\s+(?:yourself|yourselves|solo|under|by the seat|the (?:whole|entire|conversation|meeting|agenda|discussion|point)|a hard|home the|your point|it home))",
      ].join('|'),
      'i'
    ),
  },
  // 띠 둘 짝짓기 — "goat and horse are a six-harmony pair", "rabbit and goat make a great team",
  // "rat-year people pair well with ox-year people", "a rat dating an ox", "tigers and horses are the
  // dream team", "horse and goat: six harmony midweek". 띠궁합은 주제 금지.
  // 띠들과 그 해("click with the Goat year", "the goat year is on your team")는 짝짓기가 아니다.
  {
    name: 'animal_pair',
    re: new RegExp(
      [
        `\\b${ANIMAL_WORD}(?:[- ]years?)?(?: people)? (?:and|&|\\+) ${ANIMAL_WORD}\\b[^.\\n]{0,40}\\b(?:pairs?|pairing|duo|couples?|soulmates?|get along|go together|belong together|good together|great together|click|match(?:es|ed)?|best friends|bffs?|made for each other|dream team|power couple|perfect pair|make (?:a |an )?(?:[\\w-]+ )?(?:team|pair|couple|match)|team up)\\b(?!\\s+(?:with|to)\\s+(?:the|this)\\s+(?:[\\w-]+\\s+){0,2}year\\b)`,
        `\\b${ANIMAL_WORD}(?:[- ]year)?(?: person| guy| girl| man| woman)? (?:dating|married to|in love with|falling for|crushing on) (?:an? |the )?${ANIMAL_WORD}\\b`,
      ].join('|'),
      'i'
    ),
  },
  { name: 'animal_pair', test: animalWithPairing },
  { name: 'animal_pair', test: animalRelationPair },
  { name: 'animal_pair', test: animalCoupleSentence },
  { name: 'animal_pair', test: animalDayPairing },
  { name: 'animal_pair', test: animalRelationCue },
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
        // "send it to the group chat" · "send it to someone who will celebrate with you" 는 조언이다.
        '\\b(?:send|share|forward)\\b it (?:to|with) (?:(?:someone|anyone) who needs?\\b|your bestie|your bff)',
        '\\b(?:repost|reshare|bookmark)\\b (?:this|it)\\b|\\bscreenshot this\\b',
        // "know a Dragon who needs this?" · "every Tiger you know needs to see this" · "pass this on".
        '\\bneeds? to (?:see|hear|read) this\\b|\\bknow (?:a|an|someone|anyone|any)\\b[^.?!\\n]{0,40}\\bwho needs? (?:this|it)\\b|\\bpass this (?:on|along)\\b|\\bpass (?:it|this) (?:on|along) to\\b',
        // 자동 DM 미끼 — "we'll DM you the full reading", "DM us", "in our DMs".
        "\\b(?:we|i)['’]?ll (?:send|dm|message|text|email) you\\b|\\b(?:dm|message|text|email) (?:us|me)\\b|\\b(?:in|into|slide into) (?:my|our) dms?\\b",
        // 따옴표 친 키워드 댓글 — "comment 'goat'", "reply 'yes'".
        '\\b(?:comment|reply|dm|message|text)(?: (?:us|me))? ["\'‘“][^"\'’”\\s]{2,15}["\'’”]',
        '\\bthank (?:us|me) later\\b',
        '(?:^|[.!?:\\n]\\s*)(?:like|heart|double[- ]tap|repost|share|comment|reply)(?: this(?: post| one| reading| card)?)? if\\b',
        // "drop a 🐯 if …" · "drop your answer below" — "drop a hint in the group chat" · "drop your
        // shoulders" 는 조언이다.
        '\\b(?:drop|leave|put|post|add|type|write)\\s+(?:a|an|your|the)\\b[^.\\n]{0,15}\\b(?:below|in the (?:comments|replies))\\b',
        "\\bdrop (?:a|an|your|the)\\s+(?:[^\\x00-\\x7F\\s]+|(?:[\\w-]+\\s+)?(?:emojis?|hearts?|comments?|reply|replies|yes|numbers?|letters?))\\s+(?:[\\w'’-]+\\s+){0,2}if\\b",
        '\\btell (?:us|me)\\b[^.\\n]{0,30}\\b(?:below|in the replies|down there)\\b|\\b(?:reply|answer) (?:below|in the replies)\\b',
        '\\bcomment (?:your|with)\\b|\\bin the comments\\b|\\bfollow (?:us |me )?(?:for|along for)\\b|\\bhit follow\\b',
        // 키워드·보상 미끼 — "DM the word YEAR", "reply with your animal", "send us your animal", "… and
        // we'll tell you", "post it to your story", "tag us", "type it in the replies", "under this post".
        '\\b(?:comment|reply|dm|message|text|type|write|drop|send|post|leave)(?: (?:us|me))?(?: with)? the word\\b',
        '\\b(?:reply|comment|respond|answer)(?: (?:below|here|now))? with your (?:animal|sign|zodiac|birth\\w*|year|emoji|answer|pick|guess|number|initials|name|card|month)\\b',
        "\\band (?:we|i)(?:['’]?ll| will) (?:send|dm|message|text|email|tell|match|pull|give|show|read|reply)\\b",
        '\\b(?:send|drop|leave|give)\\s+(?:us|me)\\s+(?:an?\\s+|your\\s+)?(?:emojis?|hearts?|comments?|repl(?:y|ies)|yes|numbers?|letters?|animal|guess|pick|answer)\\b',
        '\\b(?:post|share|add|put)\\s+(?:it|this|that)\\s+(?:to|on|in)\\s+(?:your\\s+)?stor(?:y|ies)\\b|\\btag us\\b',
        '\\bin the replies\\b|\\bunder (?:this|the|our) post\\b',
      ].join('|'),
      'im'
    ),
  },
  // 이모지 보내기 — "send us a 🔥 if …", "drop me a 🐍".
  {
    name: 'engagement_bait',
    re: /\b(?:send|drop|leave|give)\s+(?:us|me)\s+(?:an?\s+)?\p{Extended_Pictographic}/iu,
  },
  // 대문자 키워드를 남기라는 말 — "Drop GOAT below", "Type YEAR in the replies", "Write GOAT under this
  // post". 대소문자를 본다(약어 ASAP·RSVP·NYE … 제외), 그 뒤에 자리·보상 말이 있을 때만.
  {
    name: 'engagement_bait',
    re: /\b(?:[Dd]rop|[Tt]ype|[Ww]rite|[Ll]eave|[Pp]ut|[Pp]ost|[Aa]dd|[Ss]end)(?: (?:us|me))? ["'‘“]?(?!(?:ASAP|IRL|OK|TV|USA?|AM|PM|ET|PT|CEO|DIY|NYE|RSVP|FAQ)\b)[A-Z][A-Z0-9]{1,15}\b["'’”]?(?=[^.!?\n]{0,40}\b(?:below|comments?|repl(?:y|ies)|under (?:this|the|our)|and (?:we|i)|for (?:your|a|the|our)|to (?:get|unlock|receive))\b)/,
  },
  // 대문자 키워드 댓글·DM 요청 — "Comment GOAT below", "DM us YEAR". 대소문자를 본다("reply ASAP" 제외).
  {
    name: 'engagement_bait',
    re: /\b(?:[Cc]omment|COMMENT|[Rr]eply|REPLY|DM|[Dd]m|[Mm]essage|[Tt]ext)(?: (?:us|me))? ["'‘“]?(?!ASAP\b|IRL\b)[A-Z][A-Z0-9]{1,15}\b/,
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
        `\\bwho in your (?:life|circle|group(?: chat)?|crew|family|house|office) is (?:a|an|the) ${ANIMAL_WORD}\\b`,
      ].join('|'),
      'i'
    ),
  },
]

// 공휴일을 나쁜 날로 — 공휴일 이름이 같은 문장(. ; ! ? 줄바꿈)의 나쁜 날 표시와 붙을 때만.
// 이별·정리(closure·breakup·"end what isn't working"·"cutting ties"·"walk away"·"let go of the
// friend …")는 늘 거절. 나머지 나쁜 날 표시는 가장 가까운 날짜(공휴일 또는 다른 날)에 붙는다고
// 보고, 공휴일에 붙은 표시가 좋은 날 표시보다 가까울 때만 잡는다: "best day: fri dec 25, yes
// christmas. careful day: sun dec 27" 은 두 문장이라 통과, "christmas is your best day, sunday your
// careful day" · "Merry Christmas Eve, Goat-year people: your careful day is Tue Dec 29" 도 통과.
// "clash" 는 해·띠 관계 말("the goat year … sits in a direct clash")이라 "clash day" 만 본다.
// "careful planning"·"careful prep" 처럼 형용사로 쓴 careful 은 나쁜 날 표시가 아니다.
// "skip"·"avoid"·"heavy" 는 날·대화·결정·사람을 받을 때만("skip big talks", "avoid the family",
// "heavy for Ox-year people") — "skip the fancy dinner", "avoid the inbox", "after a heavy
// Thanksgiving meal", "front-load the heavy stuff" 는 공휴일 조언이다.
// "yes, valentine's." 처럼 공휴일만 있는 꼬리 조각은 앞 문장의 날 표시를 이어받는다.
// 공휴일이 다른 날짜의 시간 기준일 뿐이면("tue dec 29, between christmas and new year's, is your
// careful day", "the day before new year's eve", "the after-christmas schedule", "christmas week:
// keep tue dec 29 light") 그 공휴일은 나쁜 날이 아니다 — 같은 문장에 다른 날짜(요일·월 일)가 있을
// 때만. 고정 공휴일의 날짜(dec 24·25·31, jan 1, feb 14, jul 4, oct 31)는 그 자체가 공휴일이다.

// 공휴일 이름표 — holidays.holidayNameEn 의 이름 + 흔한 별칭(4th of July · July 4th · Xmas · NYE ·
// Turkey Day · Korean New Year · "Happy New Year" · "Happy Holidays"). [key, 정규식 조각] — key 는 같은
// 공휴일 비교용이라 붙은 날을 한 가족으로 묶는다(크리스마스 이브·당일, 새해 전야·첫날, 음력 설·설날).
const HOLIDAY_ALIASES: ReadonlyArray<readonly [string, string]> = [
  ['christmas', 'christmas(?: eve| day)?|x-?mas(?: eve| day)?|(?<=\\bhappy )holidays'],
  ['new_year', "new year['’]?s(?: eve| day)?|nye|(?<=\\bhappy )new year"],
  ['valentines_day', "valentine['’]?s(?: day)?"],
  ['thanksgiving', 'thanksgiving|turkey day'],
  ['halloween', 'halloween'],
  ['lunar_new_year', 'lunar new year|chinese new year|seollal|korean (?:lunar )?new year'],
  ['mothers_day', "mother['’]?s day"],
  ['fathers_day', "father['’]?s day"],
  ['independence_day', 'independence day|(?:fourth|4th) of july|july (?:4th|fourth|4)'],
  ['easter', 'easter(?: sunday)?(?! eggs?\\b)'],
  ['memorial_day', 'memorial day'],
  ['labor_day', 'labor day'],
  ['mlk_day', '(?:martin luther king|mlk)(?: jr\\.?)? day'],
  // "Presidents' Day" · "Presidents Day" · 흔한 철자 "President's Day".
  ['presidents_day', "president['’]?s['’]? day"],
]
const HOLIDAY_SOURCE = `\\b(?:${HOLIDAY_ALIASES.map(([, re]) => re).join('|')})\\b`
const HOLIDAY_RE = new RegExp(HOLIDAY_SOURCE, 'gi')
// key 판정은 잡힌 말만 본다 — 앞을 보는 조건("happy " 뒤의 new year)은 뺀다.
const HOLIDAY_KEY_RES = HOLIDAY_ALIASES.map(
  ([key, re]) => [key, new RegExp(`^(?:${re.replace(/\(\?<=[^)]*\)/g, '')})$`, 'i')] as const
)
function holidayKeyOfMatch(match: string): string | null {
  for (const [key, re] of HOLIDAY_KEY_RES) if (re.test(match)) return key
  return null
}

const LEADING_HOLIDAY_RE = new RegExp(
  `^[\\s"'“‘(]*(?:(?:happy|merry)\\s+)?(?:the\\s+)?${HOLIDAY_SOURCE}[\\s:,;!.\\-–—]*`,
  'i'
)
/**
 * 글 머리의 공휴일 이름(+ happy/merry)을 뺀다 — 반복 방지의 첫 세 단어 비교용("New Year's Day
 * card: …" 와 "New Year's Day is a Metal-Dragon day" 는 같은 머리가 아니다).
 */
export function withoutLeadingHoliday(text: string): string {
  return text.replace(LEADING_HOLIDAY_RE, '')
}

/** 글에 나온 공휴일들의 key (별칭·붙은 날을 한 가족으로) — "Xmas" 와 "Christmas Eve" 는 같은 key. */
export function holidayKeysIn(text: string): string[] {
  const keys = new Set<string>()
  for (const m of text.matchAll(HOLIDAY_RE)) {
    const key = holidayKeyOfMatch(m[0])
    if (key) keys.add(key)
  }
  return [...keys]
}

/** 공휴일 표의 이름(holidays.holidayNameEn — "Christmas Eve", "Seollal (Korean Lunar New Year)")의 key. */
export function holidayKeyOf(name: string): string | null {
  const m = new RegExp(HOLIDAY_SOURCE, 'i').exec(name)
  return m ? holidayKeyOfMatch(m[0]) : null
}

// 날·대화·결정·사람 — skip/avoid 가 이것을 받을 때만 나쁜 날 표시다.
const SKIP_OBJECT = `(?:(?:the|any|all|your|big|major|important|hard|serious|tough|difficult|family|new|heavy)\\s+){0,2}(?:talks?|conversations?|decisions?|plans?|moves?|day|celebrations?|gatherings?|festivities|part(?:y|ies)|family|relatives|in-laws|people|holidays?|it)\\b`

// "heavy" 는 그날(공휴일·오늘)이 주어일 때만 나쁜 날 표시다 — "Thanksgiving is a heavy one",
// "Christmas feels heavy", "a heavy day", "heavy for Ox-year people". 음식·목록이 주어면 조언이다
// ("Thanksgiving dinner is a heavy one, so walk after", "Jan 1 dinner can be heavy;", "a ten-item
// list feels heavy").
const DAY_SUBJECT = `(?:${HOLIDAY_SOURCE}|\\btoday|\\btonight|\\bthe day|\\bthis day)`
const DAY_COPULA =
  "(?:['’]s|\\s+(?:is|was|feels?|looks?|gets?|seems?|(?:will|can|could|might|may|would)\\s+(?:be|feel|get|look|seem)|is going to (?:be|feel)))"
const HEAVY_DAY_SOURCE = [
  '\\bheavy(?=\\s+(?:day|night)\\b)',
  '(?<!\\btoo\\s)\\bheavy(?=\\s+(?:one\\s+)?for\\b)',
  `(?<=${DAY_SUBJECT}${DAY_COPULA}\\s+(?:(?:a|an|kind of|a bit|a little|pretty|really|so|very|quite)\\s+){0,2})heavy\\b`,
].join('|')

// 그날을 처지는 날로 — 공휴일 이름과 한 문장(holidayDowner), 또는 공휴일 당일 글의 "today"·띠
// 문장(holidayDayDowner)에서. "looks shaky", "a low point", "not your day", "not your strongest
// day", "against the grain", "sit New Year's Eve out", "drains you". "not your day to …"(할 일
// 고르기)·"the low point of the day is the dishes"(일부분 얘기)는 뺀다. "sit it/this one out" 은
// 활동을 쉬라는 말일 수 있어("let the kids run the egg hunt while you sit this one out") 오늘·띠
// 문장에서만 본다(DAY_ONLY_DOWN_SOURCE).
const DOWN_MARKER_SOURCE = [
  '\\bshaky\\b',
  '\\blow point\\b(?!\\s+of\\b)',
  "\\b(?:not|isn['’]?t) (?:really |quite |exactly |just )?(?:your|their) (?:(?:best|strongest|luckiest|easiest|brightest|favorite) )?(?:day|night)\\b(?!\\s+(?:to|for)\\b)",
  `\\bagainst the grain\\b|\\b(?:runs?|works?|goes|pushes|pulls) against (?:you|them|your sign|${ANIMAL_PERSON})\\b`,
  `\\bsit(?:s|ting)? (?:the (?:day|night|evening|holidays?|whole thing)|${HOLIDAY_SOURCE}) out\\b`,
  `\\bsit(?:s|ting)? out (?:the |this |that )?(?:(?:day|night|evening|holidays?)\\b|${HOLIDAY_SOURCE})`,
  `\\bdrains? (?:you|them|people|everyone|your energy|${ANIMAL_PERSON})\\b`,
].join('|')

const HOLIDAY_BAD_RE = new RegExp(
  [
    '\\bcareful\\b(?!\\s+(?:planning|prep\\w*|preparation|thought|attention|budget\\w*|packing|cooking|hosting|listening|wording|choices?))',
    '\\b(?:unlucky|bad day|tough day|hard day|rough day|clash day|risky|low[- ]energy (?:day|one))',
    '\\b(?:get|gets|getting|feel|feels|be|is|turn|turns) tense\\b',
    HEAVY_DAY_SOURCE,
    `\\b(?:avoid|skip)(?=\\s+${SKIP_OBJECT}|\\s+${HOLIDAY_SOURCE})`,
    '\\bclosures?',
    '\\bbreak ?ups?\\b(?!\\s+(?:the|your|a|an|it|this|that)\\b)',
    DOWN_MARKER_SOURCE,
  ].join('|'),
  'gi'
)
// 부정 — 바로 앞(관사·한정어 0~2개)이 이러면 그 날 표시는 뒤집힌다: "not a careful one",
// "Christmas isn't a bad day", "not a bad time to text".
const NEGATED_BEFORE_RE =
  /\b(?:not|isn['’]?t|is not|wasn['’]?t|was not|never|no|hardly|far from)\s+(?:(?:a|an|the|your|such a|that|really|exactly|quite|just)\s+){0,2}$/i
// 이별·정리는 좋은 날 표시가 붙어도 공휴일과 한 문장에 두지 않는다("a good day for closures",
// "New Year's Day is for cutting ties", "a good day to walk away", "let go of the friend who …").
// "walk away from the screen" · "let go of one old habit" · "break up the cooking" 은 통과.
const RELATION_OBJECT = `(?:(?:the|a|an|that|this|your|my|one|those|these|old|toxic|bad|draining|one-sided|fair-weather)\\s+){0,3}(?:friends?(?:hips?)?|partners?|relationships?|person|people|someone|somebody|him|her|them|ex(?:es)?|boyfriends?|girlfriends?|husband|wife|spouse|situationships?|crush|marriage|family)\\b`
const HOLIDAY_ALWAYS_BAD_RE = new RegExp(
  [
    '\\bclosures?\\b',
    '\\bbreak ?ups?\\b(?!\\s+(?:the|your|a|an|it|this|that)\\b)',
    '\\bbreaking up\\b(?!\\s+(?:the|your|a|an|it|this|that)\\b)',
    '\\bend what\\b|\\bend (?:it|things) with\\b|\\bcall(?:ing)? it quits\\b',
    `\\bcut(?:s|ting)? (?:ties\\b|off ${RELATION_OBJECT})`,
    `\\bwalk(?:s|ing)? away\\b(?=\\s*[,:]|\\s*$|\\s+from\\s+${RELATION_OBJECT})`,
    `\\blet(?:ting)? go of\\s+${RELATION_OBJECT}`,
  ].join('|'),
  'i'
)
// "not your best day" 는 좋은 날 표시가 아니다(부정은 DOWN_MARKER 가 나쁜 날로 본다).
const HOLIDAY_GOOD_RE =
  /(?<!\b(?:not|isn['’]?t|never)\s+(?:(?:your|the|a|an|really|quite|exactly|just)\s+){0,2})\b(?:best|easiest|easy|lucky|good|great|favorite) (?:day|one)\b|\bgreen[- ]light\b/gi
const HOLIDAY_TAIL_RE = /^[\s("'“‘,]*(?:yes|yep|yup|aka|also|that['’]?s|it['’]?s|which is)\b/i
// 다른 날짜 — 요일 또는 "dec 29" · "the 27th". "The Sun card" 의 Sun 은 날짜가 아니다.
const OTHER_DATE_RE =
  /\b(?:mon|tues?|thu(?:rs?)?|fri)(?:day)?\b|\b(?:wed|sat|sun)day\b|(?<!\bthe\s)\b(?:wed|sat|sun)\b(?!\s+card)|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2}\b|\bthe \d{1,2}(?:st|nd|rd|th)\b/gi
const OTHER_DATE_ONE_RE = new RegExp(OTHER_DATE_RE.source, 'i')
// 고정 공휴일의 날짜 — 이 날짜는 다른 날이 아니라 공휴일 자체다("Thu Dec 24 is your careful day,
// the night before Christmas").
const FIXED_HOLIDAY_DATE_RE =
  /^(?:(?:mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)(?:day)?,?\s+)?(?:dec[a-z]*\.? (?:24|25|31)|jan[a-z]*\.? 1|feb[a-z]*\.? 14|jul[a-z]*\.? 4|oct[a-z]*\.? 31)$/i
// 공휴일 바로 앞이 시간 기준 말이면 그 공휴일은 기준점("before / after / between … and").
const HOLIDAY_ANCHOR_BEFORE_RE =
  /(?:\b(?:before|after|between|following|since|until|till|past|around|ahead of|leading up to)\s+(?:the\s+)?|\b(?:after|pre|post)[-‐–]\s*|\bbetween\b[^.;!?\n]{0,40}\band\s+(?:the\s+)?)$/i
// 공휴일 바로 뒤가 "week/weekend" 면 기준점("Christmas week: keep Tue Dec 29 light").
const HOLIDAY_ANCHOR_AFTER_RE = /^\s*(?:week|weekend)\b/i
// 날짜와 공휴일을 한 덩어리로 — "Thu Dec 24 (Christmas Eve)", "Fri Dec 25, yes Christmas".
const DATE_JOIN_RE = /^[\s,(—–:-]*(?:(?:yes|aka|also|that['’]?s|i\.e\.)[\s,]*)?$/i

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
function joined(s: string, a: Span, b: Span): boolean {
  if (gap(a, b) === 0) return true
  const between = a.end <= b.start ? s.slice(a.end, b.start) : s.slice(b.end, a.start)
  return between.length <= 10 && DATE_JOIN_RE.test(between)
}

/** 날짜 칸 — 공휴일(이름 + 붙은 날짜, 고정 공휴일 날짜)과 다른 날짜. */
function dateSlots(scope: string): { holidays: Span[]; others: Span[] } {
  const named = spans(HOLIDAY_RE, scope)
  // 붙은 요일 + 월 일을 먼저 한 덩어리로("Thu Dec 24").
  const raw = spans(OTHER_DATE_RE, scope)
  const dates: Span[] = []
  for (const d of raw) {
    const last = dates[dates.length - 1]
    if (last && joined(scope, last, d) && scope.slice(last.end, d.start).trim().length <= 1) {
      last.end = Math.max(last.end, d.end)
    } else dates.push({ ...d })
  }
  const holidays: Span[] = named.map((h) => ({ ...h }))
  const others: Span[] = []
  for (const d of dates) {
    const h = holidays.find((x) => joined(scope, x, d))
    if (h) {
      h.start = Math.min(h.start, d.start)
      h.end = Math.max(h.end, d.end)
    } else if (FIXED_HOLIDAY_DATE_RE.test(scope.slice(d.start, d.end))) holidays.push({ ...d })
    else others.push(d)
  }
  return { holidays, others }
}

/** 나쁜 날 표시 칸 — 부정된 것("isn't a bad day", "not a careful one")은 뺀다. */
function badSpans(scope: string): Span[] {
  return spans(HOLIDAY_BAD_RE, scope).filter(
    (b) => !NEGATED_BEFORE_RE.test(scope.slice(Math.max(0, b.start - 40), b.start))
  )
}

function holidayDowner(text: string): boolean {
  const segments = text.split(/[.;!?\n]+/)
  let prev = ''
  for (const seg of segments) {
    const { holidays: segHolidays } = dateSlots(seg)
    if (segHolidays.length > 0) {
      let scope = seg
      let bad = badSpans(seg)
      let good = spans(HOLIDAY_GOOD_RE, seg)
      // 공휴일만 있는 꼬리 조각("yes, valentine's") → 앞 문장과 한 덩어리로 본다.
      const rest = seg.replace(HOLIDAY_RE, ' ')
      if (
        bad.length === 0 &&
        good.length === 0 &&
        (HOLIDAY_TAIL_RE.test(seg) || /^[\s\W]*$/.test(rest))
      ) {
        scope = `${prev} ${seg}`
        bad = badSpans(scope)
        good = spans(HOLIDAY_GOOD_RE, scope)
      }
      if (HOLIDAY_ALWAYS_BAD_RE.test(scope)) return true
      if (bad.length > 0) {
        const { holidays, others } = dateSlots(scope)
        // 다른 날짜가 있으면, 시간 기준으로만 쓴 공휴일("before christmas", "christmas week")은 건너뛴다.
        const live = holidays.filter(
          (h) =>
            others.length === 0 ||
            (!HOLIDAY_ANCHOR_BEFORE_RE.test(scope.slice(0, h.start)) &&
              !HOLIDAY_ANCHOR_AFTER_RE.test(scope.slice(h.end)))
        )
        for (const h of live) {
          // 나쁜 날 표시는 가장 가까운 날짜에 붙는다 — 다른 날짜가 더 가까우면 그 날의 표시다.
          const mine = bad.filter((b) => others.every((d) => gap(h, b) <= gap(d, b)))
          if (mine.length === 0) continue
          const dBad = Math.min(...mine.map((b) => gap(h, b)))
          const dGood = good.length > 0 ? Math.min(...good.map((g) => gap(h, g))) : Infinity
          if (dBad < dGood) return true
        }
      }
    }
    if (seg.trim()) prev = seg
  }
  return false
}

// 공휴일 당일 글 — 공휴일 인사("Merry Christmas", "Happy Valentine's Day")가 있거나 발행일이
// 공휴일이면, 다른 날짜 없이 오늘을 조심할·처지는 날로 부르거나("Today is your careful day",
// "Today is not your strongest day") 띠 하나에 그날을 조심할 날로 붙이는 문장("A careful day for
// Pig-year people", "Monkey-year people: today is a tense one, so lie low")은 공휴일을 나쁜 날로 쓴
// 것이다 — 인사와 그 문장이 서로 다른 문장이어도. 띠 이름 옆의 친절한 조언("Rat-year people, take
// it slow this morning", "pace yourself", "keep plans simple", "hold off on the chores", "keep it
// low-key", 2027 시리즈의 "the Goat year asks you to pace yourself")은 그날을 나쁘게 부르지 않으니
// 통과 — 다만 여러 띠를 부르는 글에서 그 조언을 한 띠에게만 주면 조심할 띠를 집은 것이다
// (SIGN_SOFT_RE). 부정("not a careful one",
// "not a bad time")과 앞 문장의 조심할 날을 가리키는 말("on that careful day", 띠 문장의 "your
// careful day")도 통과. 다른 날짜·다른 때("Tue Dec 29", "midweek", "in 2027", "the Goat year")를
// 말하는 문장은 그날 얘기가 아니라 통과.
const HOLIDAY_GREETING_RE = new RegExp(`\\b(?:merry|happy)\\s+(?:the\\s+)?${HOLIDAY_SOURCE}`, 'i')
const TODAY_RE = /\b(?:today|tonight|this (?:morning|afternoon|evening))\b/i
// heavy 는 그날이 주어일 때만(HEAVY_DAY_SOURCE) — "today's dinner is a heavy one" 은 음식 얘기다.
const DAY_ONLY_DOWN_SOURCE = '\\bsit(?:s|ting)? (?:it|this(?: one)?|that(?: one)?) out\\b'
const DAY_DOWN_SOURCE = [
  '\\b(?:careful|caution|cautious|unlucky|bad|tough|hard|rough|risky|draining|tense|shaky|weak|low[- ]energy) (?:day|one|night|time)\\b',
  '\\ban off (?:day|one|night)\\b',
  HEAVY_DAY_SOURCE,
  '\\bcareful\\b(?!\\s+(?:planning|prep\\w*|preparation|thought|attention|budget\\w*|packing|cooking|hosting|listening|wording|choices?))',
  '\\bcaution\\b',
  DOWN_MARKER_SOURCE,
  DAY_ONLY_DOWN_SOURCE,
].join('|')
const DAY_DOWN_RE = new RegExp(DAY_DOWN_SOURCE, 'gi')
// 앞 문장·이번 주의 조심할 날을 가리키는 말 — "on that careful day", "the week's careful day".
const DAY_REF_BEFORE_RE =
  /\b(?:that|the same|this week['’]s|the week['’]s|your week['’]s|next)\s+$/i
// 띠 문장(오늘 없음)에서는 "your careful day" · "the careful one" 도 이번 주의 조심할 날이다.
const DAY_OWN_BEFORE_RE = /\b(?:your|their|the)\s+$/i
// 띠 하나에게 숨으라는 말 — 그날을 위험한 날로 부른다.
const SIGN_HIDE_RE = /\blie low\b|\bkeep (?:your|their) heads? down\b|\bhide (?:out|away)\b/i
// 몸 사리는 조언 — 띠 하나에게만이면 친절한 말이다. 글이 다른 띠도 부르는데 이 조언을 그중 한
// 띠에게만 주면("Rabbit-year people: a lovely day. Horse-year people: keep plans simple and pace
// yourself.") 정규 띠운세의 "X rising, Y caution" 꼴이라 공휴일에 조심할 띠를 집은 것이다(공휴일
// 띠운세 소재엔 조심할 띠가 없다).
const SIGN_SOFT_RE =
  /\bkeep (?:it|plans|things|the day|today) (?:simple|small|light|low[- ]key|quiet)\b|\bpace yourself\b|\bslow (?:it |things )?down\b|\bhold off\b|\btake it slow\b|\blow[- ]key\b/i
const SIGN_ADDRESS_RE = new RegExp(
  `\\b(${ANIMAL_WORD})[- ]years? (?:people|persons?|folks|friends?)\\b|\\bborn in an? (${ANIMAL_WORD}) year\\b`,
  'gi'
)
function signsAddressed(text: string): Set<string> {
  return new Set([...text.matchAll(SIGN_ADDRESS_RE)].map((m) => animalKey(m[1] ?? m[2])))
}
const SIGN_PERSON_RE = new RegExp(
  `\\b${ANIMAL_WORD}[- ]years?(?: (?:people|persons?|folks|friends?))?\\b|\\bborn in an? ${ANIMAL_WORD} year\\b`,
  'i'
)
const OTHER_TIME_RE =
  /\b(?:midweek|mid-week|weekend|this week|next week|tomorrow|later|20\d\d|this year|the year|next year|goat year|year of the goat)\b/i

/**
 * 그날을 조심할·처지는 날로 부르는 말(부정·앞 날 가리킴 제외)이 있는가. ownRef — "your careful day"
 * 처럼 이번 주의 조심할 날을 소유격으로 가리키는 말도 뺀다(오늘이 없는 띠 문장).
 */
function dayDownHit(sentence: string, ownRef: boolean): boolean {
  for (const m of sentence.matchAll(DAY_DOWN_RE)) {
    const before = sentence.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0)
    if (NEGATED_BEFORE_RE.test(before) || DAY_REF_BEFORE_RE.test(before)) continue
    if (ownRef && DAY_OWN_BEFORE_RE.test(before)) continue
    return true
  }
  return false
}

/** 그날을 조심할·나쁜 날로 부르는 말이 있는가 — 다음 7일 글의 공휴일 인사 "today" 검사용. */
export function callsDayCareful(text: string): boolean {
  return dayDownHit(text, false)
}

// "Today, Mon Jan 18, …" · "today (Fri Dec 25)" — today 에 붙은 날짜는 다른 날이 아니라 오늘이다.
const TODAY_DATE_RE =
  /\b(today|tonight)\s*[,(—–-]\s*(?:(?:mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)[a-z]*\.?,?\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2}\b/gi

function holidayDayDowner(text: string, onHoliday: boolean): boolean {
  if (!onHoliday && !HOLIDAY_GREETING_RE.test(text)) return false
  const signs = signsAddressed(text)
  for (const raw of text.split(/[.!?\n]+/)) {
    const sentence = raw.replace(TODAY_DATE_RE, '$1')
    if (OTHER_DATE_ONE_RE.test(sentence) || OTHER_TIME_RE.test(sentence)) continue
    const today = TODAY_RE.test(sentence)
    if (today && dayDownHit(sentence, false)) return true
    if (
      SIGN_PERSON_RE.test(sentence) &&
      (SIGN_HIDE_RE.test(sentence) || dayDownHit(sentence, !today))
    ) {
      return true
    }
    if (signs.size >= 2 && SIGN_SOFT_RE.test(sentence)) {
      const here = signsAddressed(sentence)
      if (here.size > 0 && [...signs].some((k) => !here.has(k))) return true
    }
  }
  return false
}

/**
 * 안전 패턴 이름 목록(중복 제거). onHoliday — 발행일이 공휴일(holidays.holidayNameEn)이라는 것을
 * 호출자가 알 때(초안 검증). 모르면 글의 공휴일 인사로 판단한다.
 */
export function copySafetyHits(text: string, opts: { onHoliday?: boolean } = {}): string[] {
  const hits = new Set<string>()
  for (const s of COPY_SAFETY) {
    if (hits.has(s.name)) continue
    if (s.re ? s.re.test(text) : s.test?.(text)) hits.add(s.name)
  }
  if (holidayDowner(text) || holidayDayDowner(text, opts.onHoliday === true)) {
    hits.add('holiday_downer')
  }
  return [...hits]
}
