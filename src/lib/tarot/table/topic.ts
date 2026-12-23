// src/lib/tarot/table/topic.ts
//
// 질문이 어떤 이야기인지 낱말로만 가른다(모델 호출 없음). 자리 이름과 되묻는 질문을 고르는 데 쓴다.
// 틀려도 큰일은 아니다 — 못 알아보면 누구에게나 맞는 'open' 으로 간다.

export type QuestionKind =
  | 'stayOrGo' // 이 회사, 계속 다닐까
  | 'choice' // 둘 중 하나 · 할까 말까
  | 'love' // 상대가 있는 사랑
  | 'single' // 아직 상대가 없는 사랑
  | 'work'
  | 'money'
  | 'outcome' // 될까요?
  | 'open' // 지금 들어야 할 말

/** 화면이 고르는 다섯 묶음(작은 삽화 · 예시 질문). */
export type QuestionTopic = 'work' | 'love' | 'money' | 'choice' | 'general'

const WORDS = {
  love: /\b(ex|boyfriend|girlfriend|husband|wife|partner|spouse|fianc[eé]+|dat(?:e|ed|es|ing)|crush|love[ds]?|relationships?|married|marry|marriage|divorced?|break ?up|broke up|breaking up|situationship|soulmate|reach(?:es)? out|text(?:s|ed)? me|miss(?:es)? me|together again|get back together|feelings? for me|cheat\w*)\b|연애|사랑|남자 ?친구|여자 ?친구|남친|여친|남편|아내|와이프|전남친|전여친|헤어[지졌진질]|재회|썸|짝사랑|고백|결혼|이혼|그 ?사람|그분|상대방|바람피|커플|소개팅|인연|애인|(?:나|저)를? ?좋아|[날절] ?좋아/gi,
  work: /\b(jobs?|work(?:ing|place)?(?! out)|boss|career|quit(?:ting)?|resign\w*|office|company|promot(?:ion|ed)|interview\w*|co-?workers?|colleagues?|manager|hired|fired|fire me|laid off|layoffs?|business|freelanc\w*)\b|직장|회사|이직|퇴사|취업|취직|면접|상사|동료|승진|커리어|사업|창업|일자리|업무|알바/gi,
  money:
    /\b(money|rent|bills?|debts?|afford|loans?|savings?|save (?:up|more|money)|mortgage|paychecks?|salary|raise|credit cards?|budget|expenses?|cash|financ\w*|invest\w*|income)\b|돈|월세|전세|빚|대출|저축|적금|월급|연봉|카드값|생활비|재정|금전|재물|투자|수입|지출/gi,
}

/** 연인이라고 분명히 말하는 낱말. */
const PARTNER =
  /\b(ex|boyfriend|girlfriend|husband|wife|partner|spouse|fianc[eé]+|dating|crush|situationship|soulmate|in love|falling for|feelings? for)\b|남자 ?친구|여자 ?친구|남친|여친|남편|아내|와이프|애인|연애|썸|짝사랑|고백|헤어[지졌진질]|재회/i

/** 가족 · 친구 · 반려동물. 이 이야기에 "두 분은 어떤 사이예요? 헤어졌어요" 라고 되물으면 안 된다. */
const NOT_A_PARTNER =
  /\b(mom|mum|mother|dad|father|parents?|sisters?|brothers?|siblings?|sons?|daughters?|kids?|child(?:ren)?|grand(?:ma|pa|mother|father|parents?|kids?)|aunts?|uncles?|cousins?|nieces?|nephews?|in-?laws?|family|friends?|roommates?|neighbou?rs?|landlord|teacher|professor|doctor|therapist|dogs?|cats?|pupp(?:y|ies)|kittens?|pets?)\b|엄마|어머니|아빠|아버지|부모님?|언니|누나|동생|아들|할머니|할아버지|이모|고모|삼촌|사촌|조카|시댁|가족|친구|이웃|집주인|선생님|교수님|강아지|고양이/i

/** 다른 낱말이 없을 때만 사랑으로 보는 약한 실마리 — "그가 나를 자를까"의 he 는 상사일 수 있다. */
const SOMEONE =
  /\b(he|she|him|her|this person|that person|about us|between us|with them|from them)\b|우리 ?사이|이 ?사람(?:이랑|하고|과|은|이)|걔(?:가|는|랑)/i

const NO_ONE_YET =
  /\b(meet (?:someone|somebody|anyone|the one|my)|find (?:love|someone|somebody|a partner|the one)|still single|am i single|be single|new (?:love|relationship)|next (?:relationship|partner)|love life)\b|(새로운|새) (?:인연|사랑|사람)|인연을? 만[나날]|언제 연애|연애 ?운|솔로|소개팅/i

const STAY_OR_GO =
  /\b(quit(?:ting)?|resign\w*|leave|leaving|start looking|look(?:ing)? for (?:a |another )?(?:new )?(?:job|work)|(?:change|switch|new) (?:jobs?|careers?)|stay (?:in|at|with) (?:this|my|the))\b|이직|퇴사|그만 ?두|그만 ?둘|옮[길겨기]|더 다[닐녀]|계속 다[닐녀]/i

const EITHER_OR =
  /\bor\b|\bversus\b|\bvs\b|\bwhich (?:one|way)\b|아니면|둘 중|중에|할까 ?말까|말까/i
const SHOULD_I =
  /\b(should i|do i (?:take|accept|say|move|go|tell|sign)|is it (?:time|worth|smart|a good idea)|would it be (?:better|smart|wise))\b|해야 (?:할까|하나|될까|돼)|하는 게 (?:좋|맞|나)|[가-힣]도 ?(?:될까|돼요?|괜찮을까)|[할갈볼살낼줄둘]까요?\s*[?？]?\s*$/i
const WILL_IT =
  /\b(will|won[’']?t|am i going to|is (?:he|she|it|this|he|they) going to|are (?:they|we) going to|do i have a chance|any chance|when (?:will|do|does|is|am))\b|될까|[올될날질을]까요?\s*[?？]?\s*$|언제/i

const count = (re: RegExp, q: string) => (q.match(re) ?? []).length

/** "뭘 해야 할까"는 두 갈래가 아니다. */
const WHAT_SHOULD =
  /\b(?:what|how|where|who|why|when)(?: \w+)? should i\b|(?:뭘|뭐|무엇|무얼|어떻게|언제|어디|왜)[^?？]*(?:할까|해야)/i

export function kindOf(question: string): QuestionKind {
  const q = question.trim()
  if (!q) return 'open'
  const romance = PARTNER.test(q) || !NOT_A_PARTNER.test(q)
  const love = romance ? count(WORDS.love, q) : 0
  const work = count(WORDS.work, q)
  const money = /broke up/i.test(q) ? 0 : count(WORDS.money, q)

  if (love > 0 && love >= work && love >= money) return NO_ONE_YET.test(q) ? 'single' : 'love'
  if (romance && NO_ONE_YET.test(q)) return 'single'
  // "이 회사 더 다닐까, 돈은 줄어드는데" 처럼 섞이면 일이 먼저다.
  if (work > 0 && work + 1 >= money) {
    if (STAY_OR_GO.test(q)) return 'stayOrGo'
    if (EITHER_OR.test(q) || (SHOULD_I.test(q) && !WHAT_SHOULD.test(q))) return 'choice'
    return 'work'
  }
  if (romance && work === 0 && money === 0 && SOMEONE.test(q)) return 'love'
  if (money > 0) return EITHER_OR.test(q) && !WILL_IT.test(q) ? 'choice' : 'money'
  if (EITHER_OR.test(q) || (SHOULD_I.test(q) && !WHAT_SHOULD.test(q))) return 'choice'
  if (WILL_IT.test(q)) return 'outcome'
  return 'open'
}

export function topicOf(question: string): QuestionTopic {
  switch (kindOf(question)) {
    case 'stayOrGo':
    case 'work':
      return 'work'
    case 'love':
    case 'single':
      return 'love'
    case 'money':
      return 'money'
    case 'choice':
      return 'choice'
    default:
      return 'general'
  }
}

// ── 한 번에 두 가지를 물었을 때 ────────────────────────────────────────────────

const EN_ASKS = '(?:should|will|does|is|are|do|did|can|am|why|when|what|how|which|who)'
const JOINED = new RegExp(`^(.*?\\b${EN_ASKS}\\b.{6,}?),?\\s+and\\s+(${EN_ASKS}\\b.{6,})$`, 'i')

/** 앞말에 기대는 물음("Or should I go?" · "Is it worth it?" · "어떻게 해야 할까?"). 따로 떼면 뜻을 잃는다. */
const LEANS =
  /^(?:(?:and|but|so|then) )?(?:or\b|(?:(?:why|when|where|how|what) )?(?:is|was|will|would|could|can|does|did|should|if) (?:it|(?:this|that)(?! (?:year|month|week|summer|job|relationship|person|guy|man|woman|move|new|coming)))\b|what (?:do|should|can|would) (?:i|you|we) (?:do|think|say)\b|yes or no\b)|\b(?:it|that|this)[?？]+$|^(?:(?:그리고|근데|그럼|그러면) )?(?:아니면|아님|혹은|그게|그건|이게|이건|왜 그|어떻게 [해하]|어떡|어쩌|언제쯤|괜찮)/i

/** "Really?" · "정말?" 같은 추임새는 질문 하나로 치지 않는다. */
const isWhole = (s: string) => (/[가-힣]/.test(s) ? s.length >= 6 : s.split(' ').length >= 3)

const label = (s: string) => {
  const bare = s
    .replace(/^(?:and also|and|also|but|그리고|또|근데)\s+/i, '')
    .replace(/[?？.\s]+$/, '')
  return `${bare.charAt(0).toUpperCase()}${bare.slice(1)}?`
}

interface TwoQuestions {
  readonly asks: readonly [string, string]
  /** 질문이 아닌 문장들. 어느 쪽을 고르든 사정은 그대로 남아야 한다. */
  readonly story: readonly string[]
}

function twoIn(question: string): TwoQuestions | null {
  const asks: string[] = []
  const story: string[] = []
  let unfinished = false // 마지막 물음이 아직 혼자 설 수 없는 말뿐이다
  for (const s of question.replace(/\s+/g, ' ').match(/\S.*?[.!?？。…]+(?=\s|$)|\S.*$/g) ?? []) {
    if (!/[?？]$/.test(s)) {
      story.push(s.trim())
      continue
    }
    const leans = LEANS.test(s) || !isWhole(s)
    if (asks.length === 0) {
      asks.push(s)
      unfinished = leans
    } else if (leans || unfinished) {
      asks.push(`${asks.pop()} ${s}`)
      unfinished &&= leans
    } else {
      asks.push(s)
    }
  }
  if (asks.length < 2) {
    // 물음표 없이 "… and will he …" 로 이어 물었을 수도 있다.
    const m = JOINED.exec(asks[0] ?? story.at(-1) ?? '')
    if (!m || LEANS.test(m[2])) return null
    if (asks.length === 0) story.pop()
    asks.splice(0, 1, m[1], m[2])
  }
  const [a, b] = asks.map(label)
  return a.toLowerCase() === b.toLowerCase() ? null : { asks: [a, b], story }
}

/** 한 번에 두 가지를 물었으면 그 둘. 어느 것부터 볼지 되묻기 위한 것이라, 확실할 때만 나눈다. */
export const twoQuestionsIn = (question: string): readonly [string, string] | null =>
  twoIn(question)?.asks ?? null

/** 둘 중 고른 질문 하나와, 함께 적은 사정. */
export function justThisOne(question: string, index: 0 | 1): string {
  const two = twoIn(question)
  return two ? [...two.story, two.asks[index]].join(' ') : question
}
