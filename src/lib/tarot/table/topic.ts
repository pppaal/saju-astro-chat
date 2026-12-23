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
  love: /\b(ex|boyfriend|girlfriend|husband|wife|partner|spouse|fianc[eé]+|dat(?:e|ed|es|ing)|crush|love[ds]?|relationships?|married|marry|marriage|divorced?|break ?up|broke up|breaking up|situationship|soulmate|reach(?:es)? out|text(?:s|ed)? me|miss(?:es)? me|together again|get back together|feelings? for me|cheat\w*)\b|연애|사랑|남자 ?친구|여자 ?친구|남친|여친|남편|아내|와이프|전남친|전여친|헤어[지졌진질]|재회|썸|짝사랑|고백|결혼|이혼|그 ?사람|그분|상대방|바람피|커플|소개팅|인연|애인/gi,
  work: /\b(jobs?|work(?:ing|place)?(?! out)|boss|career|quit(?:ting)?|resign\w*|office|company|promot(?:ion|ed)|interview\w*|co-?workers?|colleagues?|manager|hired|fired|laid off|layoffs?|business|freelanc\w*)\b|직장|회사|이직|퇴사|취업|취직|면접|상사|동료|승진|커리어|사업|창업|일자리|업무|알바/gi,
  money:
    /\b(money|rent|bills?|debts?|afford|loans?|savings?|save (?:up|more|money)|mortgage|paychecks?|salary|raise|credit cards?|budget|expenses?|cash|financ\w*|invest\w*|income)\b|돈|월세|전세|빚|대출|저축|적금|월급|연봉|카드값|생활비|재정|금전|재물|투자|수입|지출/gi,
}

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
  const love = count(WORDS.love, q)
  const work = count(WORDS.work, q)
  const money = /broke up/i.test(q) ? 0 : count(WORDS.money, q)

  if (love > 0 && love >= work && love >= money) return NO_ONE_YET.test(q) ? 'single' : 'love'
  if (NO_ONE_YET.test(q)) return 'single'
  // "이 회사 더 다닐까, 돈은 줄어드는데" 처럼 섞이면 일이 먼저다.
  if (work > 0 && work + 1 >= money) {
    if (STAY_OR_GO.test(q)) return 'stayOrGo'
    if (EITHER_OR.test(q) || (SHOULD_I.test(q) && !WHAT_SHOULD.test(q))) return 'choice'
    return 'work'
  }
  if (work === 0 && money === 0 && SOMEONE.test(q)) return 'love'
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

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const EN_ASKS = '(?:should|will|does|is|are|do|did|can|am|why|when|what|how|which|who)'
const JOINED = new RegExp(`^(.*?\\b${EN_ASKS}\\b.{6,}?),?\\s+and\\s+(${EN_ASKS}\\b.{6,})$`, 'i')

/** "Really?" · "정말?" 같은 추임새는 질문 하나로 치지 않는다. */
const isWhole = (s: string) => (/[가-힣]/.test(s) ? s.length >= 5 : s.split(' ').length >= 3)

/** 한 번에 두 가지를 물었으면 그 둘. 어느 것부터 볼지 되묻기 위한 것이라, 확실할 때만 나눈다. */
export function twoQuestionsIn(question: string): readonly [string, string] | null {
  const q = question.trim().replace(/\s+/g, ' ')
  let parts = (q.match(/[^?？]+[?？]+/g) ?? []).map((s) => s.trim())
  if (parts.length < 2) {
    const m = JOINED.exec(q)
    if (!m) return null
    parts = [m[1], m[2]]
  }
  const [a, b] = parts
    .slice(0, 2)
    .map((s) =>
      capital(
        s.replace(/^(?:and also|and|also|but|그리고|또|근데)\s+/i, '').replace(/[?？.\s]+$/, '')
      )
    )
  if (![a, b].every(isWhole) || a.toLowerCase() === b.toLowerCase()) return null
  return [`${a}?`, `${b}?`]
}
