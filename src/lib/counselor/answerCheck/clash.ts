/** 같은 때 같은 일을 하라고도 하지 말라고도 한 곳 — 한 답 안의 모순. 순수. */
import type { Hit } from './calendar'
import { looseWhens, type Point } from './dates'
import type { Sentence } from './text'
import type { AnswerLang } from './types'

/** 무엇을 하나 — 때가 같아도 하는 일이 다르면 모순이 아니다. */
const ACTS: Readonly<Record<AnswerLang, readonly (readonly [string, RegExp])[]>> = {
  ko: [
    ['sign', /계약|서명|사인/],
    ['move', /이사/],
    ['wed', /결혼식|예식|식을 올/],
    ['open', /문을? 열|개업|오픈|여는 날/],
    ['talk', /대화|이야기|얘기|말을 꺼/],
    ['meet', /만나|만남|데이트/],
    ['message', /연락|답장|문자|메시지/],
    ['apply', /지원|원서|면접/],
    ['quit', /퇴사|사표|그만두/],
    ['pay', /송금|결제|잔금|큰돈/],
  ],
  en: [
    ['sign', /\b(?:sign|signing|contract|lease)\b/i],
    ['move', /\b(?:move in|move house|moving day|moving house)\b/i],
    ['wed', /\bwedding\b/i],
    ['open', /\b(?:open the|opening day|launch)\b/i],
    ['talk', /\b(?:talk|conversation|bring it up)\b/i],
    ['meet', /\b(?:meet|date night|get together)\b/i],
    ['message', /\b(?:message|text|write|send|call)\b/i],
    ['apply', /\b(?:apply|application|interview)\b/i],
    ['quit', /\b(?:quit|resign|hand in your notice)\b/i],
    ['pay', /\b(?:pay|payment|transfer)\b/i],
  ],
}
/** 문장이 끝까지 좋다고만 하거나 하지 말라고만 할 때만 본다. */
const YES: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?:가장|제일|더)?\s?(?:좋아요|나아요|좋은 (?:날|때)(?:이에요|예요)|맞아요|권해요|추천해요|(?<!지\s?마|피)(?:하세요|잡으세요|여세요|보내세요|만나세요))[.!)\s]*$/,
  en: /\b(?:is|are|works) (?:the )?(?:best|good|a good (?:day|time)|well|fine)\b|^(?:So,?\s|Then,?\s)?(?:Sign|Move|Talk|Meet|Send|Write|Call|Apply|Open|Pay)\b/,
}
const NO: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?:피하세요|피하는 게 좋아요|지 마세요|미루세요|말리고 싶어요|(?:좋지|맞지) 않아요|안 좋아요|나쁜 (?:날|때)(?:이에요|예요))[.!)\s]*$/,
  en: /\b(?:avoid|don't|do not|skip|not a good (?:day|time)|bad (?:day|time)|worst)\b/i,
}
/** 견주거나 조건을 다는 문장은 한쪽 말이 아니다. */
const MIXED: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /지만|는데|대신|말고|보다|다면|라면|으면|반대로|빼고/,
  en: /\b(?:but|though|although|unless|if|instead|rather|except|however|while)\b/i,
}

interface Told {
  yes: boolean
  year: number | null
}
/** 지금까지의 답이 말한 때와 일. */
export type ClashState = Map<string, Told>

const dayKey = (p: Point) => `${p.month}-${p.day ?? '*'}`

export function clashHits(s: Sentence, state: ClashState, lang: AnswerLang): Hit[] {
  const whens = looseWhens(s.text, lang)
  const no = NO[lang].test(s.text)
  if (whens.length !== 1 || s.cells || MIXED[lang].test(s.text)) return []
  if (!no && !YES[lang].test(s.text)) return []
  const acts = ACTS[lang].filter(([, re]) => re.test(s.text))
  if (acts.length !== 1) return []
  const [w] = whens
  const key = `${acts[0][0]} ${dayKey(w.from)} ${dayKey(w.to)}`
  const before = state.get(key)
  const year = w.from.year ?? w.to.year
  if (!before) {
    state.set(key, { yes: !no, year })
    return []
  }
  if (before.yes === !no || (before.year !== null && year !== null && before.year !== year))
    return []
  return [
    {
      kind: 'good_and_bad',
      data:
        lang === 'ko'
          ? `앞에서는 ${before.yes ? '하라고' : '하지 말라고'} 했다`
          : `earlier it said ${before.yes ? 'to do it' : 'not to do it'}`,
      at: w.at,
      end: w.end,
    },
  ]
}
