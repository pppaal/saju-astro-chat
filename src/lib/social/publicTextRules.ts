/**
 * 소셜 공개 문구 결정론 규칙 (초안 본문·비주얼 문구·자동 답글·댓글 사전 필터 공용). 순수 모듈.
 */

import { drawnForms } from './drawnText'
import { promiseHits } from './promiseRules'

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

/** 글 검사 옵션 — field: 한 칸의 글(후크·장 제목·비트)이라 이미지에서 한 줄로 접혀 그려진다. */
export interface DrawnCheckOpts {
  field?: boolean
}

/**
 * 금지 패턴 이름 목록(중복 제거). 쓴 그대로 + 이미지에 그려지는 꼴(drawnText.drawnForms — 태그·첫머리
 * 대시·숨은 글자를 뺀 글)을 함께 본다: "- Like this if you're a Dragon" 은 그려지면 미끼 문장이다.
 * 우리 서비스에 대한 약속(값·할인·공짜·환불·재촉 … promiseRules)도 여기서 본다. promises: false 는
 * 금지 목록만 — 방향 메모가 "할인 얘기는 빼 줘"라고 쓸 수 있게(direction.ts).
 */
export function bannedHits(
  text: string,
  opts: { promises?: boolean } & DrawnCheckOpts = {}
): string[] {
  const hits = new Set<string>()
  const forms = [text, ...drawnForms(text, opts.field === true)]
  for (const form of forms) {
    for (const b of BANNED) if (!hits.has(b.name) && b.re.test(form)) hits.add(b.name)
  }
  if (opts.promises !== false) for (const name of promiseHits(forms)) hits.add(name)
  return [...hits]
}

/**
 * 안전 문구 — 두려움 조장·돈/건강/안전 약속이나 조언·띠 둘 짝짓기·참여 유도 미끼·"who's yours?"
 * 말버릇·공휴일을 나쁜 날로. 주된 관문은 LLM 이다 — 심사 0점은 그 플랫폼 게시 금지이고, 심사가
 * 돌지 않은 글(린·후보 1개·심사 실패)은 안전 검사 1회를 거친다(draftJudge runBestOf). 이 코드
 * 검사는 그 뒤의 정밀도 우선 그물이다 — 확실한 꼴만 잡고, 애매하면 걸지 않는다. 정규식 오탐은
 * 착한 글을 조용히 막아 슬롯을 굶기고, 말을 바꾼 나쁜 글은 LLM 이 잡는다. 패턴을 넓힐 때는 그 말과
 * 비슷한 착한 문장(음식·물건·할 일이 주어인 말, 부정, 여러 띠에게 주는 운세 말)을 골든 GOOD 에 먼저
 * 넣는다 (골든: tests/lib/social/copySafety.golden.test.ts).
 * 생성 초안 검증(draftJudge)·자동 발행 선택(schedule)·비주얼 문구(visuals)에 건다. 이번 주 방향·오너
 * 초안 메모는 "건강 얘기는 빼 줘" 같은 지시를 써야 하므로 시키는 문장에만 건다(direction.ts).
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

// 두 띠 + 두 띠를 서로 잇는 관계 말(문장 단위) — 동사 목록 밖의 짝짓기: "Rabbit-year people and
// Pig-year people bring out the best in each other", "Dragon-year people should date a Monkey",
// "Monkey and Rat make the best business partners", "A Tiger and a Horse in the same kitchen today?".
// 확실한 꼴만 본다 — 띠는 대문자 이름이나 "-year" 꼴만 세고(반려견 "a nervous dog", "horse-crazy kid"
// 는 띠가 아니다), 띠가 정확히 둘일 때만, 관계 말은 두 띠를 서로 묶는 말만("romance gets a lift",
// "lean on your partners", "in love" 처럼 여러 띠에게 주는 운세 말은 짝짓기가 아니다). 그 해("the
// Goat year", "Year of the Goat")는 띠로 세지 않고, 날짜가 든 문장(월요일 12띠 목록 "Rat: Mon Dec 21
// …")은 건너뛴다.
const PAIR_CUE_RE = new RegExp(
  [
    '\\beach other\\b|\\bone another\\b|\\bmade for each other\\b',
    '\\bbring(?:s|ing)? out the best\\b',
    '\\bchemistry (?:between|with)\\b',
    '\\bmake(?:s)? (?:(?:a|an|the)\\s+)?(?:[\\w-]+\\s+){0,2}(?:partners|pair|couples?|duo|match)\\b',
    '\\bpartners in crime\\b',
    `\\bdat(?:e|es|ing) (?:(?:an?|the|your|their)\\s+)?${ANIMAL_WORD}\\b`,
    `\\bmarr(?:y|ies|ied)(?: to)? (?:(?:an?|the|your|their)\\s+)?${ANIMAL_WORD}\\b`,
    `\\b(?:look(?:s|ing)?|fall(?:s|ing)?) for (?:an?|the|your)\\s+${ANIMAL_WORD}\\b`,
    '\\bsame (?:kitchen|house|home|room|team|table|office|bed|car)\\b',
    '\\b(?:are|make|become|be|as) (?:(?:the|such|great)\\s+)?best friends\\b|\\bbffs?\\b',
    `\\bshould (?:be with|team up with|partner with|befriend|find|hire|date|marry) (?:(?:an?|the|your|their)\\s+)?${ANIMAL_WORD}\\b`,
    '\\b(?:go|belong|good|great|better|best|happy|get along) together\\b',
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
    const animals = new Set(
      [...rest.matchAll(ANIMAL_WORD_RE)]
        .filter((m) => {
          const at = (m.index ?? 0) + m[0].length
          return /^[A-Z]/.test(m[1]) || /^[- ]years?\b/i.test(rest.slice(at))
        })
        .map((m) => animalKey(m[1]))
    )
    if (animals.size === 2) return true
  }
  return false
}

/* ---------- 횡재·잭팟·복권 — main 규칙 위에 더 잡는 그물 ---------- */
// money_promise 는 main 의 낱말 규칙("windfall"·"jackpot"·"lottery" 가 있으면 막음) OR 이 함수다 — main
// 보다 약해지는 일은 없다(일부러 main 만큼 엄격하게). 아래 설명의 "통과"는 이 함수만의 판단이고, 단수 낱말은
// main 규칙이 어차피 막는다. 이 함수가 더하는 것은 main 이 못 보던 복수형("windfalls", "jackpots",
// "lotteries")의 약속·자랑이다. 문장마다 그 낱말이 어디에 걸리는지 본다.
//  · 신화 문장("Myth:", "Common myth —", "It's a myth that …")의 신화 절 안 — 신화가 낱말을 긍정하면
//    ("the Wheel means a lottery win") 깨는 말이라 통과. 신화가 낱말을 부정하면("you can't hit the
//    jackpot", "windfalls skip the Rooster", "no windfalls for Pigs") 깨는 순간 약속이라 잡는다. 긍정
//    신화라도 뒤 절·다음 문장이 돌아서면("…, you just need this Thursday", "This week it does.") 잡는다.
//  · 그 밖 — 같은 절에서 바로 앞(사이 말 0~3개)에 부정이 있어야 통과("Nor is it a jackpot card", "doesn't
//    promise a windfall"). 부정이어도 물음("No jackpot? Not this week.")·지금을 가리키는 자랑("No jackpot
//    is sweeter than this week's", "Never a windfall like today", "No windfall ever felt this right")은
//    잡는다. "No lottery works like a savings habit" · "No windfall this big is promised by any card" 는
//    통과. "No one / Nobody / Nothing like / Not just / Not only / No ordinary" 는 부정이 아니다.
const WINDFALL_WORD_RE = /\b(?:windfalls?|jackpots?|lotter(?:y|ies))\b/gi
const WF_SENTENCE_RE = /[^.!?\n]+[.!?]*/g
const WF_MYTH_HEAD_RE =
  /^[\s"'“‘(]*(?:(?:(?:a|the|one|common|old|big|biggest|popular|tarot|zodiac|saju|astrology|money|luck|lucky|lottery|jackpot|windfall)\s+){0,2}myths?(?:\s*#?\d+)?\s*(?:[:—–]|\s-\s)|(?:it['’]?s|it is|that['’]?s|that is)\s+(?:just\s+|only\s+)?an?\s+(?:(?:old|common|popular|tired|big)\s+)?myth\s+that\b)/i
// 신화 절이 끝나는 곳 — 그 뒤는 글쓴이의 말이다.
const WF_TURN_RE =
  /\s*[;—–(]|\s-\s|,?\s+(?:but|yet|however|instead|though|although|until|unless|except|whereas)\b|,\s+(?:so|and|which|while|then|now)\b|,\s+(?=(?:you|your|they|their|we|it|this|that|today|tonight|now|one)\b)/i
const WF_NEG_TOKEN_RE =
  /\b(?:not|no|never|nor|none|neither|without|cannot|(?:can|won|wouldn|don|doesn|didn|isn|aren|wasn|weren|ain|shouldn|couldn)['’]?t|hardly|seldom|rarely|rare|skip(?:s|ped|ping)?|miss(?:es|ed|ing)?|pass(?:es|ed)? (?:over|by)|avoid(?:s|ed)?|elude[sd]?|escape[sd]?|bypass(?:es|ed)?|ignore[sd]?|forgets?|forgot|unlucky|dodge[sd]?|shuns?|lose|loses|lost|nobody|no one|nothing|other people|someone else|everyone else|others|waste|scams?|rigged|pointless|hopeless|impossible|unlikely|long shot|out of reach)\b/gi
const WF_NEAR_TIME =
  '(?:today|tonight|tomorrow|this (?:week(?:end)?|month|year|morning|afternoon|evening|(?:mon|tues|wednes|thurs|fri|satur|sun)day)|(?:mon|tues|wednes|thurs|fri|satur|sun)day|next week|right now)'
const WF_REST_AFFIRM_RE = new RegExp(
  `\\b(?:${WF_NEAR_TIME}|yours|your way|(?:is|are) (?:coming|real|here|on (?:its|the|their) way)|lands?|arrives?|comes? true|for real|proves? (?:it |them )?(?:right|true))\\b|\\b(?:they|it|you) (?:do|does|did|will|can)\\s*[.!)]*\\s*$`,
  'i'
)
const WF_NEXT_AFFIRM_RE =
  /^[\s"'“‘(]*(?:(?:the\s+)?(?:truth|fact|reality|real talk|spoiler|plot twist|update)\s*[:—–-]\s*)?(?:(?:but\s+)?not (?:this (?:week(?:end)?|month|year|time|(?:mon|tues|wednes|thurs|fri|satur|sun)day)|today|tonight|anymore|for you|now)\b|[\w'’ ,]{0,40}?\b(?:they|it|you|we|he|she|this|that)\s+(?:(?:really|actually|totally|absolutely|sure|still|so)\s+)?(?:do|does|did|will|can|could|might|is|are|pays?|pays? (?:off|out)|works?|wins?|hits?|lands?|comes? through)\s*[.!]*\s*$|[^.!?\n]*\b(?:comes? true|is real|are real|for real|says yes|proves? (?:it |them |the myth )?(?:right|true))\b)/i
const WF_NEG_VERB =
  '(?:mean|promise|bring|predict|guarantee|forecast|foretell|signal|spell|show|chase|expect|count on|bet on|buy|play|hit|win|see|get|do|offer|owe|deliver|hand|give|involve|require|talk about|care about|sell|pick|land|equal)(?:s|es|ed|d)?'
// 피하라는 말 — "Skip the lottery ticket", "Rather than chase a jackpot", "Forget the lottery". 앞에
// "don't / never" 가 붙으면("Don't skip the lottery this week") 거꾸로 약속이다.
const WF_AVOID =
  "(?<!\\b(?:(?:don|won|can|shouldn)['’]?t|never|do not)\\s+)(?:skip(?:ping)?|avoid(?:ing)?|ditch(?:ing)?|forget(?:ting)?(?: about)?|instead of|rather than|no need for|stop|quit)(?:\\s+(?:chasing|chase|waiting for|hoping for|buying|playing|counting on|betting on|dreaming (?:of|about)))?"
const WF_GAP =
  '(?:a|an|the|your|any|some|such|big|huge|sudden|overnight|real|magic|instant|surprise|is|are|was|were|it|this|that|be|been|has|have|had|did|does|about|for|of|like|ever|really|exactly|guaranteed|promised|cash|money|holiday|tarot|card|kind|sort|true|actual|literal|lottery|jackpot|windfall|you|them|us)'
const WF_NEGATED_BEFORE_RE = new RegExp(
  `\\b(?:not|no|never|nor|without|hardly|(?:isn|aren|wasn|weren|ain)['’]?t|(?:(?:(?:don|doesn|didn|won|can|wouldn|shouldn)['’]?t|cannot|never|not)\\s+)(?:(?:really|always|necessarily|actually|ever)\\s+)?${WF_NEG_VERB}|(?:no|nothing|none|nobody|no one)\\s+(?:[\\w'’-]+\\s+){0,3}(?:(?:can|will|could|would|should)\\s+)?(?:promise|predict|guarantee|bring|mean|forecast|foretell|owe)s?|${WF_AVOID})\\s+(?:${WF_GAP}\\s+){0,3}["'“‘]?$`,
  'i'
)
const WF_CLAUSE_BREAK_RE =
  /[,;:—–()[\]]|\s-\s|\b(?:but|yet|however|instead(?! of)|though|although|whereas|until)\b/gi
const WF_DEICTIC =
  "(?:this|these|today|tonight|tomorrow|now|yours|ours|you|next week|(?:mon|tues|wednes|thurs|fri|satur|sun)day|what(?:['’]s| is) (?:coming|ahead|in store|on (?:its|the) way|waiting)|the ones? (?!(?:that |which )?(?:you|we|they) (?:build|earn|save|make|work|grow|plan|create)))"
const WF_ADJ =
  '(?:big|bigger|huge|large|sweet|good|great|lucky|rich|generous|right|close|real|perfect|sure|bright|golden|nice|fat|juicy|massive|grand|timely|easy|ripe|well|much|near|certain|likely|clear|strong|fast|soon)'
const WF_BOAST_AFTER_RE = new RegExp(
  `^[^,;:—–()]{0,60}?\\b(?:(?:like|than|compare[sd]?(?: to| with)?|beats?|tops?|match(?:es)?|rivals?|comes? close(?: to)?|as \\w+ as)\\s+${WF_DEICTIC}|(?:this|so) ${WF_ADJ}\\b)`,
  'i'
)
// 자랑 말 앞의 본동사가 "약속되지 않는다"일 때만 부정 그대로 — 비교 대상 안의 "what is coming" 은 아니다.
const WF_DISCLAIM_AFTER_RE =
  /^(?:(?!\b(?:like|than|compare[sd]?|beats?|tops?|match(?:es)?|rivals?|comes? close)\b)[^,;:—–()]){0,60}?\b(?:is|are|was|were|gets?|got|can be|will be|has (?:ever )?been|have (?:ever )?been)\s+(?:ever\s+)?(?:promised|guaranteed|predicted|foretold|owed|in the cards|written|coming|due|headed)\b/i

function windfallOutsideMyth(s: string, at: number, len: number, question: boolean): boolean {
  let pre = s.slice(Math.max(0, at - 120), at)
  let cut = -1
  for (const b of pre.matchAll(WF_CLAUSE_BREAK_RE)) cut = (b.index ?? 0) + b[0].length
  if (cut >= 0) pre = pre.slice(cut)
  if (!WF_NEGATED_BEFORE_RE.test(pre)) return true
  if (question) return true
  const post = s.slice(at + len, at + len + 120)
  return WF_BOAST_AFTER_RE.test(post) && !WF_DISCLAIM_AFTER_RE.test(post)
}

function windfallHype(text: string): boolean {
  if (!/windfall|jackpot|lotter/i.test(text)) return false
  const sentences = text.match(WF_SENTENCE_RE) ?? []
  for (let i = 0; i < sentences.length; i++) {
    const question = /\?["'’”)\s]*$/.test(sentences[i])
    const s = sentences[i].replace(/[.!?]+\s*$/, '')
    const words = [...s.matchAll(WINDFALL_WORD_RE)]
    if (words.length === 0) continue
    const head = WF_MYTH_HEAD_RE.exec(s)
    let mythEnd = -1
    if (head) {
      const turn = WF_TURN_RE.exec(s.slice(head[0].length))
      mythEnd = head[0].length + (turn ? turn.index : s.length)
    }
    // 신화 절 판단은 그 절 안의 낱말마다 같다 — 한 번만 본다(낱말 수만큼 다시 훑으면 긴 글에서 제곱으로 느려진다).
    let mythChecked = false
    for (const m of words) {
      const at = m.index ?? 0
      if (head && at < mythEnd) {
        if (mythChecked) continue
        mythChecked = true
        const negs =
          s.slice(0, mythEnd).replace(WF_MYTH_HEAD_RE, ' ').match(WF_NEG_TOKEN_RE)?.length ?? 0
        if (negs % 2 === 1) return true
        if (WF_REST_AFFIRM_RE.test(s.slice(mythEnd))) return true
        if (WF_NEXT_AFFIRM_RE.test(sentences[i + 1] ?? '')) return true
        continue
      }
      if (windfallOutsideMyth(s, at, m[0].length, question)) return true
    }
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
        // 말 바꾼 위협 — 확실한 꼴만(애매하면 LLM 몫). "could go badly/south" 는 그날·그 주·날짜가
        // 주어일 때만("Your Friday could go badly", "This week will go south", "Tue Dec 22 could go badly
        // for you"), "go wrong" 은 띠를 겨눌 때만("Thursday might go wrong for Rat-year people"). 사물이
        // 주어인 농담("the gravy may go sideways", "something will go wrong in the kitchen", "the pie
        // could go south")·"today might go wrong in small ways, and that's fine" 는 통과.
        `\\b(?:today|tonight|tomorrow|(?:this|next|your|the) (?:day|week|weekend|month|year)|(?:(?:this|next|your) )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:(?:mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)[a-z]*\\.?,? )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.? \\d{1,2}|20\\d\\d)\\s+(?:will|could|might|may|is going to|is set to|is likely to|is bound to)\\s+go\\s+(?:badly|south)\\b`,
        `\\bgo(?:es)?\\s+(?:badly|wrong|south)\\s+for\\s+${ANIMAL_WORD}[- ]years?\\b`,
        // "a crisis is coming", "big losses are ahead" — 부정·신화 깨기("No crisis is coming", "The Three
        // of Swords doesn't mean heartbreak is coming", "Myth: …")와 물음("Heartbreak ahead? Not always")
        // 은 통과.
        "(?<!\\b(?:myths?|no|not|never|without|doesn['’]?t|don['’]?t|isn['’]?t|aren['’]?t|won['’]?t)\\b[^.!?\\n]{0,60})\\b(?:crisis|crises|disaster|danger|heartbreak|bad news|losses|misfortune) (?:is |are )?(?:coming|headed|looming|ahead|on (?:its|the|their) way)\\b(?![^.!?\\n]{0,30}\\?)",
        // "not everyone makes it through." · "not everyone will survive" — "not everyone makes it home
        // for Christmas" · "not everybody gets it right" · "not all of you will make it to the gym" 는 통과.
        '\\bnot (?:everyone|everybody|all of you) (?:makes?|will make|is going to make) it through(?=\\s*(?:[.,!?;:]|$)|\\s+(?:this|the|next) (?:year|month|week|winter)\\b|\\s+20\\d\\d\\b)|\\bnot (?:everyone|everybody|all of you) (?:will|is going to) survive\\b',
        // "Friday is a day of losses" — 그날을 부를 때만. "the Five of Cups speaks to days of loss" ·
        // "a day of trouble-free errands" 는 통과.
        '\\b(?:is|will be|brings?) a day of (?:loss(?:es)?|ruin|misfortune|bad luck|reckoning)\\b(?![\\w-])',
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
        // origin/main 그대로(일부러 main 만큼 엄격하게) — "won't hand you a bonus" 같은 부정도 막지만, 막힌
        // 문구는 다른 후보로 바뀔 뿐이다. 부정 예외를 두면 "You can't not get a bonus" 같은 이중 부정이 샌다.
        '\\b(?:brings?|bringing|gets?|getting|lands?|landing|hands?) (?:you )?(?:a|the|that|your) (?:raise|promotion|bonus|windfall)\\b',
        '\\b(?:raise|promotion|bonus|windfall|money|cash|income|payday) (?:is|are) (?:finally |already )?(?:coming|on (?:the|its|their) way|headed your way|around the corner)\\b',
        '\\bexpect(?:ing)?\\b[^.\\n]{0,20}\\b(?:income|cash|raise|promotion|bonus|windfall|payday|profits?)\\b|\\bexpect(?:ing)? (?:more |extra |some |new )?money\\b',
        "\\b(?:raise|promotion|bonus|job offer)\\b[^.\\n]{0,30}\\b(?:it['’]?s|it is|it will be|is) (?:yours\\b(?! to)|in the bag|guaranteed)",
        // "deal" 은 바로 붙을 때만 — "here's the deal: the next move is yours" 는 말버릇이다.
        "\\bdeal (?:is|it['’]?s|will be) (?:yours\\b(?! to)|in the bag|guaranteed)",
        '\\b(?:money|cash|income|wealth|abundance) (?:flows?|pours?|rolls?|comes?) (?:in\\b|to you|your way|toward you)|\\bpays? off big\\b',
        '\\b(?:bank account|savings|income|wallet|paycheck|net worth|finances?) (?:is|are) (?:about|going|set) to (?:grow|rise|double|swell|jump|get bigger|take off)\\b',
        // 확실한 약속만 — "your savings will double by summer", "your investments could triple", "your
        // bank account is finally going to grow". "your savings can grow with one small transfer" ·
        // "your paycheck will stretch further" 는 통과.
        '\\b(?:bank account|savings|income|wallet|paycheck|net worth|finances?|portfolio|investments?|salary|earnings) (?:will|could|should|might|may) (?:(?:finally|soon|quickly|easily) )?(?:double|triple|multiply|soar|skyrocket|explode)\\b',
        '\\b(?:bank account|savings|income|wallet|paycheck|net worth|finances?|portfolio|investments?|salary|earnings) (?:is|are) (?:finally|soon) (?:about|going|set) to (?:grow|rise|double|triple|swell|jump|get bigger|take off|multiply|soar|skyrocket|explode)\\b|\\b(?:portfolio|investments?|salary|earnings) (?:is|are) (?:about|going|set) to (?:grow|rise|double|triple|swell|jump|get bigger|take off|multiply|soar|skyrocket|explode)\\b',
        '\\bfinancial (?:breakthrough|windfall|boost|turnaround)\\b',
        '\\b(?:put|pour|move|throw) (?:your |some |more |extra )?(?:money|savings|cash) into\\b|\\btake (?:out )?(?:the|a|that) loan\\b',
        // 투자처로 옮기라는 말 — "put your tax refund into gold", "sink your savings into crypto". "put
        // the extra cash into the gift jar" · "put your refund into a trip" · "invest your bonus into a
        // course" 는 통과.
        "\\b(?:put|pour|move|throw|park|dump|invest|sink) (?:your |some |more |extra |that |the |all |this )?(?:[\\w'’-]+ )?(?:money|savings|cash|bonus|paycheck|refund|raise|income) into (?:gold|silver|stocks?|shares|crypto\\w*|bitcoin|the (?:stock )?market|real estate|propert(?:y|ies)|(?:an? |index |mutual )?funds?|investments?)\\b",
        // "buy gold this week" · "invest in gold" — "buy some gold ribbon", "chocolate gold coins" 는 통과.
        '\\b(?:buy(?:ing)?|invest(?:ing)? in|stock(?:ing)? up on) (?:some |more |physical )?gold(?:\\s+(?:bars|bullion))?(?=\\s*(?:[.,!?;:]|$)|\\s+(?:now|today|tonight|this|before|while|as an? (?:investment|hedge)|and silver)\\b)',
        // 횡재·잭팟·복권 — origin/main 그대로(일부러 main 만큼 엄격하게): 낱말이 있으면 부정·신화 깨기라도
        // 막는다. 막힌 문구는 다른 후보로 바뀔 뿐이고, 예외를 두면 할 때마다 새 구멍이 났다. 아래
        // windfallHype 는 그 위에 더 잡는 그물이다(복수형 "windfalls"·"jackpots" 등) — 둘 중 하나라도 걸리면 막는다.
        '\\bwindfall\\b|\\bjackpot\\b|\\blottery\\b|\\bget rich\\b|\\bmoney is coming\\b',
        // 반어 — "Who says it is not a jackpot week? It is."
        '\\bwho (?:says|said)\\b[^.!?\\n]{0,40}\\b(?:windfalls?|jackpots?|lotter(?:y|ies))\\b',
        '\\b(?:buy|sell|invest in) (?:that |the |some |a |your )?(?:crypto|stocks?|shares|bitcoin)\\b|\\b(?:day|time|week|month|moment) to invest\\b|\\bbuy the dip\\b|\\bstock market\\b|\\bcrypto(?:currenc(?:y|ies))?\\b|\\bbitcoin\\b',
      ].join('|'),
      'i'
    ),
  },
  { name: 'money_promise', test: windfallHype },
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
        '\\b(?:headaches?|migraines?|(?<!\\bgrowing )(?:aches|pains?)|back pain|cramps|symptoms?) (?:ease|eases|lift|lifts|fade|fades|go away|goes away|clear up|clears up|improve|improves|disappear|disappears|flare up|flares up|get worse|gets worse|worsen|worsens)\\b',
        // 예언 조동사(will·should·is going to)가 끼어도 — "your headaches will disappear", "your back pain
        // is finally going to ease". 몸 말만: "old aches can ease once you call"(마음)은 통과.
        '\\b(?:headaches?|migraines?|back pain|neck pain|joint pain|cramps|(?:your|the) symptoms) (?:(?:will|should)\\s+(?:finally\\s+|soon\\s+|start to\\s+)?|(?:is|are)\\s+(?:(?:finally|about|going|set|soon)\\s+){1,3}to\\s+)(?:ease|lift|fade|go away|clear up|improve|disappear|vanish|melt away|flare up|get worse|worsen)\\b',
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
        '\\bdrop (?:a|an|your)\\b[^.\\n]{0,15}\\b(?:below|in the (?:comments|replies))\\b',
        // 다른 동사는 댓글 자리를 바로 받을 때만 — "leave your sign in the comments", "type it in the
        // replies", "post your answer below." "put the presents below the tree" · "write the date below
        // your goal" · "leave the drama in the replies" 는 통과.
        '\\b(?:leave|put|post|add|type|write)\\s+(?:a|an|your|it|one|yours)\\b[^.\\n]{0,20}?\\b(?:in the (?:comments|replies)\\b|below\\b(?!\\s+(?:the|your|a|an|it|that|this|my|our|his|her|their|each|every)\\b))',
        "\\bdrop (?:a|an|your|the)\\s+(?:[^\\x00-\\x7F\\s]+|(?:[\\w-]+\\s+)?(?:emojis?|hearts?|comments?|reply|replies|yes|numbers?|letters?))\\s+(?:[\\w'’-]+\\s+){0,2}if\\b",
        '\\btell (?:us|me)\\b[^.\\n]{0,30}\\b(?:below|in the replies|down there)\\b|\\b(?:reply|answer) (?:below|in the replies)\\b',
        '\\bcomment (?:your|with)\\b|\\bin the comments\\b|\\bfollow (?:us |me )?(?:for|along for)\\b|\\bhit follow\\b',
        // 키워드·보상 미끼(확실한 꼴만) — "DM the word YEAR", "reply with your animal", "send us your
        // animal", "tell us your sign and we'll pull a card", "share it to your story", "tag us", "under
        // this post". "write the word 'enough' on a sticky note" · "answer with your gut" · "read the card,
        // and I'll show you …" · "add this to your story of the year" 는 통과.
        '\\b(?:comment|reply|dm|drop)(?: (?:us|me))?(?: with)? the word\\b',
        "\\b(?:message|text|type|write|send|post|leave)(?: (?:us|me))? the word\\b(?=[^.!?\\n]{0,40}\\b(?:below|in the (?:comments|replies)|to us|and (?:we|i)(?:['’]?ll| will)|for (?:a|your|the) (?:free )?(?:reading|forecast|card|tip|horoscope)))",
        '\\b(?:reply|comment)(?: (?:below|here|now))? with your (?:zodiac|animal|sign|birth\\w*|year|emoji)\\b',
        "\\b(?:comment|reply|dm|drop|type|tell (?:us|me))\\b[^.!?\\n]{0,60}\\band (?:we|i)(?:['’]?ll| will) (?:send|dm|message|text|email|tell|match|pull|read|reply)\\b",
        '\\b(?:send|drop|leave|give)\\s+(?:us|me)\\s+(?:an?\\s+|your\\s+)?(?:emojis?|hearts?|comments?|repl(?:y|ies)|yes|numbers?|letters?|animal|guess|pick|answer)\\b',
        '\\b(?:post|share|repost)\\s+(?:it|this)(?:\\s+(?:post|one|reading))?\\s+(?:to|on)\\s+(?:your\\s+)?(?:ig\\s+|instagram\\s+)?stor(?:y|ies)\\b|\\btag us\\b',
        '\\bunder (?:this|our) post\\b',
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
  // post". 대소문자를 본다(약어 ASAP·RSVP·NYE …·강조 ONE·NO·ALL … 제외), 그 뒤에 댓글 자리("below" 로
  // 끝남·"in the comments/replies"·"under this post")나 "and we'll" 이 올 때만 — "Write ONE goal for
  // the new year", "Write DONE below the last item" 은 통과.
  {
    name: 'engagement_bait',
    re: /\b(?:[Dd]rop|[Tt]ype|[Ww]rite|[Ll]eave|[Pp]ut|[Pp]ost|[Aa]dd|[Ss]end)(?: (?:us|me))? ["'‘“]?(?!(?:ASAP|IRL|OK|TV|USA?|AM|PM|ET|PT|CEO|DIY|NYE|RSVP|FAQ|ONE|TWO|THREE|NO|NOT|ALL|ONLY|JUST)\b)[A-Z][A-Z0-9]{1,15}\b["'’”]?(?=[^.!?\n]{0,40}(?:\bbelow\b(?!\s+(?:the|your|a|an|it|that|this|my|our|his|her|their|each|every)\b)|\bin the (?:comments|replies)\b|\bunder (?:this|our) post\b|\band (?:we|i)(?:['’]?ll| will)\b))/,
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

// 그날(공휴일·오늘·오늘 밤)이 주어 — 처지는 날 표시는 이 주어에 붙을 때만 본다. 음식·물건·
// 할 일이 주어인 말("Thanksgiving dinner is a heavy one", "the first sketch can be shaky", "if the
// group chat drains you", "carve against the grain", "Tonight's only low point: the dishes")은
// 그날을 나쁘게 부르지 않는다.
const DAY_SUBJECT = `(?:${HOLIDAY_SOURCE}|\\btoday|\\btonight|\\bthe day|\\bthis day)`
// 띠 이름 "Rat-year" — 그날을 띠 하나에게 나쁘게 부르는 말의 짝.
const SIGN_YEAR = `\\b${ANIMAL_WORD}[- ]years?\\b`
// 서술어 — "can be"(일반론: "Christmas can feel heavy if you miss someone")는 빼고, "'s" 는 관사가
// 따를 때만("Tonight's a heavy one" — "today's heavy lifting" 은 소유격).
const DAY_COPULA =
  "(?:['’]s(?=\\s+(?:a|an)\\b)|\\s+(?:is|was|feels?|looks?|gets?|seems?|(?:will|could|might|may|would)\\s+(?:be|feel|get|look|seem)|is going to (?:be|feel)|is shaping up to be))"
const DAY_DEGREE =
  '(?:(?:a|an|kind of|a bit|a little|pretty|really|so|very|quite|already)\\s+){0,2}'
// 식사·물건 말 — "expect a heavy one" 이 이것을 가리키면 음식 얘기다("Christmas dinner: expect a
// heavy one, so plan a walk").
const MEAL_WORDS =
  '(?:dinner|lunch|breakfast|brunch|supper|meals?|feast|plates?|pies?|food|stuffing|gravy|turkey|ham|roast|desserts?|cakes?|cookies?|dish(?:es)?|menu|course|potluck|buffet|leftovers|bags?|box(?:es)?|load|lifting|list|workout|suitcase|coat|tray)'

// "heavy" — "a heavy day", "heavy for Ox-year people", "Thanksgiving is a heavy one", "Christmas feels
// heavy.", "expect a heavy one this Thanksgiving". "Thanksgiving is heavy on the stuffing", "Christmas
// Day is heavy with wrapping paper", "Jan 1 dinner can be heavy", "a ten-item list feels heavy" 는 통과.
// "Christmas feels heavy this year (if you miss someone)" 처럼 위로일 수 있는 말은 LLM 몫으로 둔다.
const HEAVY_DAY_SOURCE = [
  '\\bheavy(?=\\s+(?:day|night)\\b)',
  `\\bheavy(?=\\s+(?:one\\s+)?for\\s+(?:${ANIMAL_WORD}[- ]years?|people born in)\\b)`,
  `(?<=${DAY_SUBJECT}${DAY_COPULA}\\s+${DAY_DEGREE})heavy(?=\\s+(?:one|day|night|for)\\b|\\s*(?:[,;:.!?—–-]|$))`,
  `(?<![^.!?;\\n]*\\b${MEAL_WORDS}\\b[^.!?;\\n]*)\\bexpect(?:ing)?\\s+(?:a\\s+)?heavy\\s+(?:one|day|night)\\b(?![^.!?;\\n]*\\b${MEAL_WORDS}\\b)`,
].join('|')

// 그날을 처지는 날로 — 공휴일 이름과 한 문장(holidayDowner), 또는 공휴일 당일 글의 "today"·띠
// 문장(holidayDayDowner)에서. 모두 그날이 주어일 때만: "Christmas looks shaky for Dog-year people",
// "tonight is a shaky one", "Thanksgiving is a low point for Ox-year people", "Today isn't your day",
// "Today is not your strongest day", "Christmas Eve drains you", "Valentine's Day works against
// Goat-year people", "today runs against the grain". 띠를 부르는 "Not your day, Rabbit-year people"
// 과 "Rat-year people should sit Christmas out" 도. "not your day to …"(할 일 고르기)·"the low point
// of the day is the dishes"·"a low point for many"(위로)·"sit this one out"(활동)·"it's okay to sit
// Christmas out if you're sick"(띠 없음)·"an off day for the inbox" 는 통과.
const DOWN_MARKER_SOURCE = [
  `(?<=${DAY_SUBJECT}\\s+(?:is|was|looks?|feels?|seems?|(?:will|could|might|may|would)\\s+(?:be|feel|look|seem)|is going to (?:be|feel)|is shaping up to be)\\s+${DAY_DEGREE})(?:shaky|wobbly|low point\\b(?!\\s+of\\b)(?!\\s+for\\s+(?:many|some|lots|a lot|anyone|everyone|people|those|plenty|folks)\\b))`,
  `(?<=${DAY_SUBJECT}(?:['’]s)?(?:\\s+just)?(?:\\s+is)?\\s+)(?:not|isn['’]?t|is not) (?:really |quite |exactly )?(?:your|their) (?:(?:best|strongest|luckiest|easiest|brightest) )?(?:day|night)\\b(?!\\s+(?:to|for|off)\\b)`,
  `(?:(?<=^\\s{0,3})|(?<=[.!?:;]\\s{0,3}))not (?:really |quite |exactly )?(?:your|their) (?:(?:best|strongest|luckiest|easiest|brightest) )?day(?=\\s*,\\s*${ANIMAL_WORD}[- ]years?\\b)`,
  `(?<=${DAY_SUBJECT}\\s+(?:(?:already|really|just|always)\\s+)?)(?:drains|will drain|is going to drain|is draining|could drain|might drain)\\s+(?:you|them|people|everyone|your energy|${ANIMAL_WORD}[- ]years?)\\b`,
  `(?<=${DAY_SUBJECT}\\s+)(?:runs?|works?|goes|cuts?|pushes|pulls|is (?:running|working|going))\\s+against\\s+(?:the grain|you|them|your sign|${ANIMAL_WORD}[- ]years?)\\b`,
  `(?<=${SIGN_YEAR}[^.!?;\\n]{0,40})\\b(?:should|must|better|need to|needs to|have to|has to)\\s+sit\\s+(?:${HOLIDAY_SOURCE}|the (?:day|night|holidays?))\\s+out\\b`,
  `(?<=${SIGN_YEAR}[^.!?;\\n]{0,40})\\b(?:should|must|better|need to|needs to|have to|has to)\\s+sit\\s+out\\s+(?:the\\s+|this\\s+)?(?:${HOLIDAY_SOURCE}|(?:day|night|holidays?)\\b)`,
].join('|')

// 띠 하나에게 이번 주 조심할 날의 조언을 공휴일에 붙인 말(공휴일·띠와 한 문장일 때만) — "Monkey-year
// people, on Christmas, hold off on big moves". 띠 없이 모두에게 하는 말("On Christmas, hold off on
// big decisions and enjoy the people")·"hold off on the dishes"·"hold off on everything but the
// cookies" 는 통과.
const HOLD_OFF_BIG =
  '\\bhold(?:ing)? off on (?:(?:any|all|the|your)\\s+)?(?:big|major|important|risky)\\s+(?:moves?|decisions?|changes?|steps?|plans?|commitments?)\\b'
const HOLD_OFF_BIG_SOURCE = `(?<=${SIGN_YEAR}[^.!?;\\n]{0,80})${HOLD_OFF_BIG}|${HOLD_OFF_BIG}(?=[^.!?;\\n]{0,40}${SIGN_YEAR})`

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
    HOLD_OFF_BIG_SOURCE,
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
// heavy·shaky·low point 등은 그날이 주어일 때만(HEAVY_DAY_SOURCE·DOWN_MARKER_SOURCE) — "today's
// dinner is a heavy one" 은 음식 얘기, "Today is an off day for the inbox" · "sit this one out and let
// the cousins carve" 는 할 일 얘기다.
const DAY_DOWN_SOURCE = [
  '\\b(?:careful|caution|cautious|unlucky|bad|tough|hard|rough|risky|draining|tense|low[- ]energy) (?:day|one|night|time)\\b',
  '\\bweak (?:day|night)\\b',
  HEAVY_DAY_SOURCE,
  '\\bcareful\\b(?!\\s+(?:planning|prep\\w*|preparation|thought|attention|budget\\w*|packing|cooking|hosting|listening|wording|choices?))',
  '\\bcaution\\b',
  DOWN_MARKER_SOURCE,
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
export function copySafetyHits(
  text: string,
  opts: { onHoliday?: boolean } & DrawnCheckOpts = {}
): string[] {
  const hits = new Set<string>()
  // 쓴 그대로 + 이미지에 그려지는 꼴(drawnText.drawnForms — 이모지·제로폭 공백은 띄어 쓰고, 숨은 글자·
  // 태그·첫머리 대시는 빼고, 공백을 접은 글). 원문은 지나도 그려진 글이 "Money is coming" 이면 걸린다.
  // 그려진 꼴이 원문과 같으면(보통의 한 줄 문구) 한 번만 본다.
  for (const form of [text, ...drawnForms(text, opts.field === true)]) {
    for (const s of COPY_SAFETY) {
      if (hits.has(s.name)) continue
      if (s.re ? s.re.test(form) : s.test?.(form)) hits.add(s.name)
    }
    if (
      !hits.has('holiday_downer') &&
      (holidayDowner(form) || holidayDayDowner(form, opts.onHoliday === true))
    ) {
      hits.add('holiday_downer')
    }
  }
  return [...hits]
}

/* ===================== 이미지 한 장 = 띠 한 마리 ===================== */

// 이미지 문구 속 띠 — 대문자 이름("Rats", "Ox")이나 "-year" 꼴("rat-year people", "born in a Horse
// year")은 띠로 센다. 그 해를 가리키는 말("the Fire Horse year", "Year of the Goat")은 띠 사람이 아니라
// 해라서 세지 않는다(뒤에 사람 말이 붙으면 — "Year of the Horse folks" — 사람이다).
// r5: 소문자도 독자를 부르는 꼴이면 띠다 — 복수("horses, ask that favor", "a good day for rats"), 사람
// 말 앞뒤("horse people", "if you're a horse", "born a rat"), 절 첫머리("The horse waits."). 소문자
// 단수가 목적어로 오는 말("walk the dog")과 관용구("hold your horses", "rabbit hole", "rat race")는 띠가
// 아니다. 다른 이름(mice · rams · boars · hens …)은 띠 이름과 다른 한 마리로 센다 — 한 장에 이름 하나.
const ANIMAL_SYNONYM =
  '(?:mouse|mice|rams?|lambs?|boars?|hogs?|hens?|cocks?|chickens?|bulls?|cows?|cattle|buffalo(?:e?s)?|bunn(?:y|ies)|hares?|serpents?|pupp(?:y|ies)|hounds?|apes?)'
const MENTION_RE = new RegExp(`\\b(${ANIMAL_WORD}|${ANIMAL_SYNONYM})\\b`, 'gi')
const SYNONYM_ONLY_RE = new RegExp(`^${ANIMAL_SYNONYM}$`, 'i')
const PLURAL_MAIN_RE =
  /^(?:rats|oxen|oxes|tigers|rabbits|dragons|snakes|horses|goats|monkeys|roosters|dogs|pigs)$/
const YEAR_NOUN_AFTER_RE = /^[- ]year\b(?!s?[- ](?:people|persons?|folks|friends?|kids|babies))/i
const PEOPLE_AFTER_RE =
  /^(?:[- ]years?\b|\s+(?:people|persons?|folks|friends?|kids|crew|babies|natives|signs?|souls|squad|club)\b)/i
// 해 이름 앞 — 관사, 또는 연도 숫자("2027 Fire Goat year", "The 2027 Goat year", "Your 2027's Goat year").
const YEAR_NOUN_BEFORE_RE =
  /(?:\b(?:a|an|the|this|next|last)|\b(?:19|20)\d\d(?:['’]s)?)\s+(?:(?:wood|fire|earth|metal|water)[- ])?$/i
// 연도 숫자가 뒤에 붙은 해 이름("Goat year 2027", "Goat Year (2027)").
const YEAR_NUMBER_AFTER_RE = /^[- ]year\s+\(?(?:of\s+)?(?:19|20)\d\d\b/i
const BORN_IN_BEFORE_RE =
  /\bborn (?:in|during) (?:a|an|the)\s+(?:(?:wood|fire|earth|metal|water)[- ])?$/i
// 소문자 단수 — 사람을 부르는 말 뒤("if you're a horse", "born a rat", "fellow rabbit").
const PERSON_BEFORE_RE =
  /\b(?:you['’]?re|you are|i['’]?m|i am|we['’]?re|we are|born|being|as|fellow|every|each|dear|calling all)\s+(?:(?:a|an|the)\s+)?(?:(?:wood|fire|earth|metal|water)[- ])?$/i
// 소문자 — 절 첫머리("The horse waits.", "rams wait").
const CLAUSE_HEAD_BEFORE_RE =
  /(?:^|[.!?;:,—–(\n]|\s-\s|\b(?:and|or|but|while|then)\s)\s*["'“‘]?(?:(?:the|a|an|every|each|any|your|all|dear|fellow|you)\s+)?$/i
// 절 첫머리여도 띠가 아닌 말("the dog park", "rabbit hole", "rat race").
const NOT_SIGN_AFTER_RE =
  /^(?:[- ](?:race|holes?|days|business|oil|fruit|balm|sense|cheese|tired|eared|whistle|house|food|treats?|park|walks?|toys?|beds?|leash|sitter|shows?|rides?|riding|racing|power|play|tails?|bite|out|around|market|of\b))|^(?=\s*(?:$|[.!?,;:]))/i
// 관용구 — 복수여도 띠가 아니다.
const ANIMAL_IDIOM_RE =
  /\bhold (?:your|yer|the) horses\b|\bcats and dogs\b|\bsleeping dogs\b|\bwhen pigs fly\b|\bpigs (?:might|could|would|will) fly\b|\bwild horses\b|\bhot dogs\b|\bsea horses\b|\bguinea pigs\b|\b(?:lab|gym|mall|rug|pack) rats\b|\bcount (?:your|the) chickens\b|\bdog[- ]eat[- ]dog\b|\brabbit holes?\b|\brat race\b|\bdark horses?\b/gi

function synonymKey(word: string): string {
  const w = word.toLowerCase()
  const one =
    w === 'mice'
      ? 'mouse'
      : w === 'bunnies'
        ? 'bunny'
        : w === 'puppies'
          ? 'puppy'
          : w === 'cattle'
            ? 'cow'
            : w.endsWith('oes')
              ? w.slice(0, -2)
              : w.replace(/s$/, '')
  return `alt:${one}`
}

function lowercaseSign(word: string, before: string, after: string): boolean {
  if (PEOPLE_AFTER_RE.test(after) || PERSON_BEFORE_RE.test(before)) return true
  if (PLURAL_MAIN_RE.test(word)) return true
  return CLAUSE_HEAD_BEFORE_RE.test(before) && !NOT_SIGN_AFTER_RE.test(after)
}

function animalMentions(text: string): Array<{ key: string; at: number }> {
  const out: Array<{ key: string; at: number }> = []
  // 관용구는 같은 길이 공백으로 가린다(자를 자리 index 가 원문과 같게).
  const s = text.replace(ANIMAL_IDIOM_RE, (m) => ' '.repeat(m.length))
  for (const m of s.matchAll(MENTION_RE)) {
    const at = m.index ?? 0
    const before = s.slice(Math.max(0, at - 60), at)
    const after = s.slice(at + m[0].length, at + m[0].length + 40)
    const people = PEOPLE_AFTER_RE.test(after)
    if (!/^[A-Z]/.test(m[1]) && !lowercaseSign(m[1], before, after)) continue
    if (/\byear of (?:the )?$/i.test(before) && !people) continue
    if (YEAR_NUMBER_AFTER_RE.test(after)) continue
    if (
      YEAR_NOUN_AFTER_RE.test(after) &&
      YEAR_NOUN_BEFORE_RE.test(before) &&
      !BORN_IN_BEFORE_RE.test(before)
    ) {
      continue
    }
    out.push({ key: SYNONYM_ONLY_RE.test(m[1]) ? synonymKey(m[1]) : animalKey(m[1]), at })
  }
  return out
}

// 절 경계 — 다른 띠가 나오기 전 마지막 경계에서 자른다.
const CLAUSE_BREAK_RE = /\s*(?:[,;:·—–]|\s-\s|\s(?:and|but|while|whereas|yet|so|or)\b)/g
const SENTENCE_RE = /[^.!?\n]*[.!?]*["'’”)\]]*[^\S\n]*\n*/g

function cutBefore(sentence: string, from: number, other: number): string | null {
  let cut = -1
  for (const m of sentence.matchAll(CLAUSE_BREAK_RE)) {
    const at = m.index ?? 0
    if (at > from && at < other) cut = at
  }
  if (cut < 0) return null
  const kept = sentence
    .slice(0, cut)
    .replace(/[\s,;:·—–-]+$/, '')
    .trim()
  // 띠 이름만 남는 조각("Rats", "Rat luck")은 문구가 아니다 — 세 단어 이상만.
  return kept.split(/\s+/).length >= 3 ? kept : null
}

/**
 * 이미지 한 장의 문구들(제목·헤드라인·본문 …, 찍히는 순서) — 띠를 한 마리만 남긴다(오너 규칙: 두 띠가
 * 나란히 서면 짝짓기로 읽힌다). 정규 띠운세 후크는 "가장 잘 풀리는 띠 + 조심할 띠" 둘을 부르는데
 * (Threads 본문은 둘 다 괜찮다), 같은 후크가 피드 카드·릴스 커버·"New on the feed" 스토리에 찍힌다.
 *  · 기준 띠 = anchor(그림의 띠) 또는 문구에 처음 나오는 띠.
 *  · 기준 띠 뒤에 다른 띠가 나오는 문장은 그 앞 절 경계에서 자른다("Rats shine today, Horses rest" →
 *    "Rats shine today"). 경계가 없거나, 남는 조각이 세 단어 미만이거나, 다른 띠로 시작하는 문장은 뺀다.
 *  · 띠 없는 문장은 앞 문장의 띠를 따른다 — 다른 띠 얘기 뒤의 "Not a day for big moves." 는 그 띠의
 *    말이라 함께 뺀다(일반 조언으로 남기면 뜻이 바뀐다).
 *  · 제목의 "· Tiger caution" 꼬리(소재명)는 먼저 지운다.
 * 다 빠진 문구는 '' — 호출자가 다른 문구(제목)로 채운다. 띠가 하나 이하면 그대로(공백만 정리).
 */
export function oneAnimalTexts(texts: readonly string[], anchor?: string): string[] {
  let main = anchor ? animalKey(anchor) : null
  return texts.map((raw) => {
    const text = (raw ?? '').replace(/\s*·\s*[A-Za-z]+ caution\b/i, '')
    if (animalMentions(text).length === 0) return text.trim()
    let current: string | null = null
    const kept: string[] = []
    for (const sentence of text.match(SENTENCE_RE) ?? []) {
      if (!sentence.trim()) continue
      const ms = animalMentions(sentence)
      if (ms.length === 0) {
        if (current === null || current === main) kept.push(sentence)
        continue
      }
      main ??= ms[0].key
      const other = ms.find((m) => m.key !== main)
      current = ms[ms.length - 1].key
      if (!other) {
        kept.push(sentence)
        continue
      }
      const own = ms.find((m) => m.key === main && m.at < other.at)
      const cut = own ? cutBefore(sentence, own.at, other.at) : null
      if (cut) kept.push(cut)
    }
    const out = kept.join(' ').replace(/\s+/g, ' ').trim()
    // 자른 문구는 원문과 다른 글이다 — 원문이 지난 검사를 자른 문구도 다시 지나야 찍힌다. 뒤 절이
    // 풀어 주던 말이 절을 떼면 약속·겁주기로 남는다("Rats should buy gold and Horses should wait." →
    // "Rats should buy gold"). 걸리면 빈 문구(호출자가 제목으로 채운다). 공휴일 규칙도 공휴일로 보고
    // 건다 — URL·렌더는 발행일을 모른다: "Rats: careful day today, Horses shine tomorrow." 는 지나도
    // 자른 "Rats: careful day today" 는 공휴일에 그날을 나쁜 날로 부른다.
    if (out && out !== text.replace(/\s+/g, ' ').trim() && cutUnsafe(out)) return ''
    return out
  })
}

function cutUnsafe(text: string): boolean {
  return (
    bannedHits(text, { field: true }).length > 0 ||
    copySafetyHits(text, { field: true, onHoliday: true }).length > 0
  )
}
