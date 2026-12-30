/**
 * 답이 말한 날짜 · 해 · 나이 · 글자 · 행성 · 별자리 · 하우스 · 궁 · 요일을 그 요청의 계산과 맞춰 본다.
 *
 * 순수: 시계 · 모델 · 네트워크가 없다. 확실한 어긋남만 돌려준다 — 견줄 자료가 없거나 어느 쪽으로 읽을지 갈리는 말은
 * 잡지 않는다. 자료의 글을 다시 읽지 않고 계산 결과(facts.ts)와 견준다.
 */
import { calendarHits, startCalendar, type Hit } from './calendar'
import { clashHits, type ClashState } from './clash'
import type { AnswerFacts } from './facts'
import { sajuHits } from './saju'
import { skyHits } from './sky'
import { sentences, type Sentence } from './text'
import type { AnswerLang, Finding } from './types'
import { whoOf } from './who'
import { ziweiHits } from './ziwei'

export { coupleFacts, oneFacts, type AnswerFacts } from './facts'
export type { AnswerLang, Finding, FindingKind } from './types'

const toFinding = (answer: string, s: Sentence, h: Hit): Finding => {
  const at = s.origin[h.at]
  const end = s.origin[h.end - 1] + 1
  return { kind: h.kind, claim: s.text.slice(h.at, h.end).trim(), data: h.data, at, end }
}

const sameList = (a: readonly string[] | null, b: readonly string[] | null) =>
  a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]))
/** 두 문장이 같은 자리의 같은 글인가 — 그러면 다시 볼 것이 없다. */
const sameSentence = (a: Sentence, b: Sentence) =>
  a.block === b.block &&
  a.start === b.start &&
  a.text === b.text &&
  a.heading === b.heading &&
  a.paragraph === b.paragraph &&
  sameList(a.head, b.head)

/**
 * 답 하나를 보는 검사. 같은 답을 조금씩 늘려 가며 물으면(answerGate) 달라진 문장부터만 다시 본다 — 결과는 처음부터
 * 본 것과 같다. talk = 앞의 대화와 이번 물음(마지막) — 해를 읽는 데만 쓴다.
 */
export function answerChecker(
  lang: AnswerLang,
  facts: AnswerFacts,
  talk: readonly string[] = []
): (answer: string) => Finding[] {
  const start = { calendar: startCalendar(talk, facts.today), told: new Map() as ClashState }
  let read: (typeof start & { s: Sentence; hits: Hit[] })[] = []
  return (answer) => {
    const all = sentences(answer)
    const same = all.findIndex((s, i) => !read[i] || !sameSentence(read[i].s, s))
    read = read.slice(0, same < 0 ? all.length : same)
    for (const s of all.slice(read.length)) {
      const before = read.at(-1) ?? start
      const calendar = { ...before.calendar, months: [...before.calendar.months] }
      const told: ClashState = new Map(before.told)
      const who = whoOf(s, facts, lang)
      const hits = [
        ...calendarHits(s, calendar, lang, facts.today),
        ...clashHits(s, told, lang),
        ...sajuHits(s, who, facts, lang),
        ...skyHits(s, who, facts, lang),
        ...ziweiHits(s, who, lang),
      ]
      read.push({ s, hits, calendar, told })
    }
    return all
      .flatMap((s, i) => read[i].hits.map((h) => toFinding(answer, s, h)))
      .sort((a, b) => a.at - b.at)
  }
}

export const checkAnswer = (
  answer: string,
  lang: AnswerLang,
  facts: AnswerFacts,
  talk: readonly string[] = []
): Finding[] => answerChecker(lang, facts, talk)(answer)
