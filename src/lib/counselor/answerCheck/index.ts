/**
 * 답이 말한 날짜 · 해 · 나이 · 글자 · 행성 · 별자리 · 하우스 · 궁 · 요일을 그 요청의 계산과 맞춰 본다.
 *
 * 순수: 시계 · 모델 · 네트워크가 없다. 확실한 어긋남만 돌려준다 — 견줄 자료가 없거나 어느 쪽으로 읽을지 갈리는 말은
 * 잡지 않는다. 자료의 글을 다시 읽지 않고 계산 결과(facts.ts)와 견준다.
 */
import { calendarHits, startCalendar, type Hit } from './calendar'
import { yearsOfTalk } from './dates'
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

/** talk = 이번 물음과 그 앞의 대화(해를 읽는 데만 쓴다). */
export function checkAnswer(
  answer: string,
  lang: AnswerLang,
  facts: AnswerFacts,
  talk = ''
): Finding[] {
  const calendar = startCalendar(yearsOfTalk(talk, facts.today))
  const told: ClashState = new Map()
  const out: Finding[] = []
  for (const s of sentences(answer)) {
    const who = whoOf(s, facts, lang)
    const hits = [
      ...calendarHits(s, calendar, lang, facts.today),
      ...clashHits(s, told, lang),
      ...sajuHits(s, who, facts, lang),
      ...skyHits(s, who, facts, lang),
      ...ziweiHits(s, who, lang),
    ]
    out.push(...hits.map((h) => toFinding(answer, s, h)))
  }
  return out.sort((a, b) => a.at - b.at)
}
