/**
 * 이어 묻는 턴의 질문 바로 앞에 붙는 줄(순수·결정론) — 앞 답이 이미 말한 때와, 이어지는 답을 쓰는 법(FOLLOW_UP).
 *
 * 앞 답은 대화 기록에 통째로 있지만 긴 글 속에 흩어져 있어, 이어지는 답이 다른 좋은 때와 다른 할 일의 날을
 * 새로 골라 앞뒤가 어긋나곤 했다. 오래된 답은 창(궁합 8개 · 답 하나 8,000자)에서 잘리기도 한다. 그래서 잘리기
 * 전의 답에서 날짜가 든 문장만 뽑아 다시 보여 준다. 무엇이 좋은 때였는지는 그 문장이 스스로 말한다.
 */
import { redactPersonalData } from '@/lib/llm/redactPersonalData'
import { sanitizeForXmlTagBoundary } from '@/lib/llm/promptSafety'
import { FOLLOW_UP } from '@/lib/prompts/counselorRules'
import { isLong, usesSheet } from '@/lib/config/counselorForm'
import type { CounselorLang } from './counselorRequest'

/** 싣는 답 — 대화의 첫 답과 가장 새 답 둘. 답 하나에서 뽑는 글자 수. */
const NEWEST_ANSWERS = 2
const MAX_CHARS_PER_ANSWER = 700
const MAX_SENTENCE_CHARS = 240

const EN_MONTH =
  /\b(?:January|February|March|April|May|June|July|August|September|October|November|December|(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b\.?\s+\d)/
const KO_MONTH = /(?<!\d)\d{1,2}\s*월(?!급)/
const WEEKDAY = /\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b|[월화수목금토일]요일/
const YEAR = /(?<!\d)20\d\d(?!\d)/

/** 달이나 요일을 말한 문장 2, 해만 말한 문장 1, 때가 없으면 0. */
export const weightOf = (s: string): number =>
  EN_MONTH.test(s) || KO_MONTH.test(s) || WEEKDAY.test(s) ? 2 : YEAR.test(s) ? 1 : 0

/** 답 → 문장들. 화면 표시(굵게 · 머리말 · 목록), 표의 줄, 끝의 이어 묻기 줄은 뺀다. */
export function sentencesOf(answer: string): string[] {
  return answer
    .split('||FOLLOWUP||')[0]
    .split('\n')
    .filter((l) => !/^\s*\|/.test(l))
    .map((l) =>
      l
        .replace(/^\s*(?:#{1,6}\s+|[-*•]\s+|\d+\.\s+|>\s+)/, '')
        .replace(/\*\*|__/g, '')
        .trim()
    )
    .flatMap((l) => l.split(/(?<=[.!?。？！]["”’)]?)\s+(?=[^a-z])/))
    .map((s) => s.trim())
    .filter(Boolean)
}

/** 때가 든 문장 — 달·요일을 말한 문장부터 자리가 찰 때까지 담고, 답에 나온 순서로 돌려준다. */
function datedSentences(answer: string): string[] {
  const all = sentencesOf(answer).map((text, at) => ({
    at,
    text: text.length > MAX_SENTENCE_CHARS ? `${text.slice(0, MAX_SENTENCE_CHARS - 1)}…` : text,
    weight: weightOf(text),
  }))
  const kept: typeof all = []
  let room = MAX_CHARS_PER_ANSWER
  for (const weight of [2, 1]) {
    for (const s of all) {
      if (s.weight !== weight || s.text.length > room) continue
      kept.push(s)
      room -= s.text.length
    }
  }
  return kept.sort((a, b) => a.at - b.at).map((s) => s.text)
}

/**
 * '[앞 답에서 이미 말한 때]'와 '[이어지는 질문]' — 앞 답(잘리기 전의 것, 오래된 것부터)이 없으면 '', 앞 답이 때를
 * 말하지 않았으면 '[이어지는 질문]'만.
 * 앞 답은 클라이언트가 보낸 글이라 재생하는 턴과 같은 가림(연락처 · 태그 글자)을 거친다.
 */
export function buildPriorDatesLine(
  prior: ReadonlyArray<{ role: string; content: unknown }>,
  lang: CounselorLang
): string {
  const answers = prior.flatMap((m) =>
    m.role === 'assistant' && typeof m.content === 'string' && m.content.trim() ? [m.content] : []
  )
  if (!answers.length) return ''
  // 계산 원본 표를 싣는 모양은 답의 모양을 여기서 정하지 않는다 — 앞에서 말한 때만 싣는다.
  const followUp = usesSheet() ? '' : `${FOLLOW_UP[lang]}\n\n`
  const shown =
    answers.length > NEWEST_ANSWERS + 1 ? [answers[0], ...answers.slice(-NEWEST_ANSWERS)] : answers
  const said = shown.flatMap(datedSentences)
  if (!said.length) return followUp
  const lines = [...new Set(said)].map((s) =>
    sanitizeForXmlTagBoundary(redactPersonalData(`- ${s}`))
  )
  const head =
    lang === 'ko'
      ? '[앞 답에서 이미 말한 때] 좋은 때, 조심할 때, 할 일의 날은 아래와 같게 둔다. 다른 일을 물으면 그 일의 때를 새로 말해도 되지만 아래와 부딪치지 않게 한다. 하나라도 바꾸면 바꾼다고 말하고 까닭을 적는다. 앞 답이 질문을 잘못 알아들은 거라면 아래는 버리고 물은 일에 새로 답한다.'
      : '[Dates you already gave] Keep the same good time, careful time and task date. A different matter may have its own time, as long as it does not clash with these. If you change one, say that you are changing it and why. If they say you misunderstood, drop these and answer what they did ask.'
  // 긴 답은 같은 때를 처음부터 다시 풀 자리가 넉넉해서, 이어지는 답이 앞의 답과 닮아졌다.
  const again = !isLong()
    ? ''
    : lang === 'ko'
      ? ' 이미 읽은 말이니 다시 풀지 않는다.'
      : " They have read these, so don't go through them again."
  return `${head}${again}\n${lines.join('\n')}\n\n${followUp}`
}
