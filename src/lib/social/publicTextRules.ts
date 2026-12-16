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
 * 안전 문구 — 두려움 조장·돈/건강/안전 약속이나 조언·띠 둘 짝짓기·"who's yours?" 말버릇.
 * 프롬프트·심사로도 막지만 코드가 최종 판정한다. 생성 초안 검증(draftJudge)·자동 발행
 * 선택(schedule)·비주얼 문구(visuals)에만 건다 — 이번 주 방향·오너 초안 메모는 "건강 얘기는
 * 빼 줘" 같은 지시를 써야 하므로 bannedHits 와 따로 둔다.
 */
const ANIMAL_WORD =
  '(?:rats?|ox|oxen|tigers?|rabbits?|dragons?|snakes?|horses?|goats?|sheep|monkeys?|roosters?|dogs?|pigs?)'
const COPY_SAFETY: Array<{ name: string; re: RegExp }> = [
  // 두려움 — "brace yourselves", "unlucky year", "plans break".
  {
    name: 'fear',
    re: /\bbrace (?:yourself|yourselves|for)\b|\b(?:unlucky|cursed|worst|dangerous|bad[- ]luck) (?:year|day|week|month|sign)\b|\bplans? (?:will )?(?:break|breaks|fall apart|falls apart|collapse|collapses|crumble|crumbles)\b|\bnothing (?:will )?goes? right\b/i,
  },
  // 돈 약속 — 승진·보너스·횡재를 약속하는 문장. "ask for the raise" 같은 조언은 통과.
  {
    name: 'money_promise',
    re: /\b(?:raise|promotion|bonus) (?:you['’]ve|you have) been waiting\b|\b(?:brings?|bringing|gets?|getting|lands?|landing|hands?) (?:you )?(?:a|the|that|your) (?:raise|promotion|bonus|windfall)\b|\bwindfall\b|\bjackpot\b|\blottery\b|\bget rich\b|\bmoney is coming\b|\b(?:buy|invest in) (?:crypto|stocks?|bitcoin)\b/i,
  },
  // 건강 — 진단·치료·정신건강 조언. 타로 키워드 'Depression'·'Anxiety' 는 소재에서도 뺀다.
  {
    name: 'health_claim',
    re: /\bdepress(?:ion|ed|ive)\b|\banxiety\b|\bmental health\b|\bpanic attacks?\b|\binsomnia\b|\bdiagnos\w*|\bmedications?\b|\bsymptoms?\b|\billness(?:es)?\b|\bdiseases?\b|\bhelps? with (?:stress|sleep|worry|worries)\b/i,
  },
  // 안전 경고 — 운전·여행·사고. 날씨/교통 조언은 운세 글의 일이 아니다.
  {
    name: 'safety_warning',
    re: /\bdrive (?:carefully|safely|safe)\b|\bon the road\b|\b(?:car )?accidents?\b|\binjur(?:y|ies|ed)\b|\b(?:avoid|skip|cancel|postpone) (?:travel(?:ing|ling)?|trips?|flights?|flying|driving)\b/i,
  },
  // 띠 둘 짝짓기 — "goat and horse are a six-harmony pair". 띠궁합은 주제 금지.
  {
    name: 'animal_pair',
    re: new RegExp(
      `\\b${ANIMAL_WORD}(?:[- ]year)?(?: people)? (?:and|&|\\+) ${ANIMAL_WORD}\\b[^.\\n]{0,40}\\b(?:pairs?|pairing|duo|couples?|soulmates?|get along|go together|click)\\b`,
      'i'
    ),
  },
  // 공휴일을 나쁜 날로 — "valentine's … careful day", "christmas … closures".
  {
    name: 'holiday_downer',
    re: /\b(?:valentine['’]?s|christmas|thanksgiving|new year['’]?s|halloween|lunar new year|mother['’]?s day|father['’]?s day)\b[^\n]{0,60}\b(?:careful|closures?|break ?ups?|unlucky|bad day|clash(?:es)?)\b|\b(?:careful|closures?|break ?ups?|unlucky|bad day|clash(?:es)?)\b[^\n]{0,60}\b(?:valentine['’]?s|christmas|thanksgiving|new year['’]?s|halloween|lunar new year|mother['’]?s day|father['’]?s day)\b/i,
  },
  // 말버릇 — 같은 맺음말이 매일 반복된다.
  { name: 'whos_yours', re: /\bwho['’]?s yours\b|\bwho is yours\b/i },
]

/** 안전 패턴 이름 목록(중복 제거). */
export function copySafetyHits(text: string): string[] {
  const hits = new Set<string>()
  for (const s of COPY_SAFETY) if (s.re.test(text)) hits.add(s.name)
  return [...hits]
}
