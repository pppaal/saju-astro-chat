/** 그 말이 누구의 자료를 말하나 — 두 사람일 때 이름과 대명사로 가린다. 순수. */
import type { AnswerFacts, PersonFacts } from './facts'
import type { Sentence } from './text'
import type { AnswerLang } from './types'

/** 문장 안의 자리 → 그 말이 맞을 수 있는 사람들. 이 가운데 누구에게도 맞지 않아야 어긋남이다. 비면 견줄 수 없다. */
export type Who = (at: number) => readonly PersonFacts[]

const ESC = /[.*+?^${}()|[\]\\]/g
/** 자료가 없는 다른 사람 — 한 사람 상담에서 남의 자리를 말하면 견주지 않는다. */
const STRANGER: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?:그분|그 사람|상대방?|남편|아내|남자\s?친구|여자\s?친구|애인|어머니|아버지|엄마|아빠|부모님|아이|딸|아들|동생|언니|누나|형|오빠|친구|상사|동료)(?:분|님)?의\s[^.]{0,24}$/,
  en: /\b(?:his|her|their|partner's|husband's|wife's|boyfriend's|girlfriend's|mother's|father's|child's|friend's|boss's)\s[^.]{0,30}$/i,
}
const YOU = /\b(?:you|your|yours|you're|you've|you'll)\b/gi
const HE = /\b(?:he|his|him|he's|he'll)\b/gi
const SHE = /\b(?:she|her|hers|she's|she'll)\b/gi
/** 두 사람을 함께 이르는 말 — 누구인지 다시 모르게 된다. */
const BOTH: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /두 분|두 사람|둘 다|서로/g,
  en: /\b(?:both|each other|each of you|the two of you|you two|together|their|they)\b/gi,
}

export function whoOf(s: Sentence, facts: AnswerFacts, lang: AnswerLang): Who {
  const { people, asker } = facts
  if (people.length === 1) return (at) => (STRANGER[lang].test(s.text.slice(0, at)) ? [] : people)
  const marks: { at: number; person: PersonFacts | null }[] = []
  const add = (re: RegExp, person: PersonFacts | null) => {
    for (const m of s.text.matchAll(re)) marks.push({ at: m.index, person })
  }
  for (const p of people) if (p.name) add(new RegExp(p.name.replace(ESC, '\\$&'), 'g'), p)
  add(BOTH[lang], null)
  if (lang === 'en') {
    add(YOU, asker === null ? null : people[asker])
    const bySex = (sex: 'male' | 'female') => {
      const of = people.filter((p) => p.sex === sex)
      return of.length === 1 && people.every((p) => p.sex) ? of[0] : null
    }
    add(HE, bySex('male'))
    add(SHE, bySex('female'))
  }
  marks.sort((a, b) => a.at - b.at)
  return (at) => {
    const last = marks.filter((m) => m.at <= at).at(-1)
    return last?.person ? [last.person] : people
  }
}
