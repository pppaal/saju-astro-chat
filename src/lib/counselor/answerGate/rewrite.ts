/**
 * 어긋난 대목 하나를 고쳐 쓰는 작은 부름 — 그 문단과 맞는 계산만 보낸다. 대화도 태어난 정보도 싣지 않는다.
 *
 * 돌아온 글은 모양부터 본다: 한 문단이고, 길이와 언어가 비슷하고, 없던 숫자가 없어야 한다. 아니면 빈 글을 돌려주고,
 * 문(gate.ts)은 그 문장을 뺀다. 부름이 실패하거나 늦으면 null 이고 원래 글이 그대로 나간다.
 */
import type { AnswerLang } from '@/lib/counselor/answerCheck'
import { resolveLlmPolicy } from '@/lib/config/llm-policy'
import { callClaude } from '@/lib/llm/claude'
import type { Rewrite, RewriteJob } from './gate'

/** 한 번 고쳐 쓰는 데 쓰는 시간의 전부(다시 부르기 포함). */
export const REWRITE_LIMIT_MS = 12_000

const SYSTEM: Readonly<Record<AnswerLang, string>> = {
  ko: `이미 쓴 상담 답에서 계산과 어긋난 말을 바로잡아요.
- <part> 안의 글을 다시 적되, <wrong>에 적힌 말만 계산에 맞게 바꿔요. 나머지는 낱말과 순서까지 그대로 둬요.
- 바꾸면 뜻이 이어지지 않는 말은 그 문장 안에서 자연스럽게 다듬어요. 어느 쪽이 맞는지 알 수 없으면 그 때나 이름을 빼고 말해요.
- 새 날짜, 새 조언, 새 이야기를 보태지 않아요. 고쳤다는 말도 하지 않아요.
- 말투와 굵은 글씨, 표의 칸 수는 그대로예요. 한 문단으로, 고친 글만 적어요.`,
  en: `You correct words in a finished counseling answer that disagree with the calculation.
- Write the text inside <part> again and change only what <wrong> lists, so that it agrees with the calculation. Keep every other word and its order.
- If a change breaks the sense of its sentence, smooth that sentence. If you cannot tell which side is right, leave that date or name out.
- Add no new date, advice or story, and do not say that something was corrected.
- Keep the tone, the bold marks and the number of table cells. One paragraph, only the corrected text.`,
}

/** 줄 맨 앞의 목록 · 머리말 표시 — 보내지 않고 돌아온 글에 다시 붙인다. */
const MARKER = /^\s*(?:(?:#{1,6}|[-*•]|\d{1,2}[.)]|>)\s+)*/
const numbers = (text: string) => text.match(/\d+/g) ?? []
const hangulShare = (text: string) =>
  (text.match(/[가-힣]/g)?.length ?? 0) / Math.max(1, text.match(/\p{L}/gu)?.length ?? 0)
const countOf = (text: string, mark: string) => text.split(mark).length - 1

export function rewritePrompt(job: RewriteJob, lang: AnswerLang) {
  const rows = job.wrong.map((w) => `- "${w.claim}" → ${w.data}`).join('\n')
  const before = job.before.trim() ? `<before>\n${job.before.trim()}\n</before>\n\n` : ''
  return {
    systemPrompt: SYSTEM[lang],
    userPrompt: `${before}<part>\n${job.part}\n</part>\n\n<wrong>\n${rows}\n</wrong>`,
  }
}

/** 돌아온 글이 그 자리에 들어갈 수 있는 모양이면 다듬어 돌려주고, 아니면 ''. */
export function fitRewrite(raw: string, job: RewriteJob): string {
  const text = raw.replace(/<\/?part>/g, '').trim()
  const { part } = job
  if (!text || /[\n<>]|\|\|/.test(text)) return ''
  if (text.length > part.length * 1.5 + 40 || text.length < part.length * 0.4) return ''
  if (Math.abs(hangulShare(text) - hangulShare(part)) > 0.3) return ''
  if (countOf(text, '|') !== countOf(part, '|')) return ''
  if (countOf(part, '**') % 2 === 0 && countOf(text, '**') % 2) return ''
  const known = new Set(
    [job.before, part, ...job.wrong.flatMap((w) => [w.claim, w.data])].flatMap(numbers)
  )
  return numbers(text).every((n) => known.has(n)) ? text : ''
}

export function rewriteBy(lang: AnswerLang, limitMs = REWRITE_LIMIT_MS): Rewrite {
  return async (job, signal) => {
    const marker = MARKER.exec(job.part)?.[0] ?? ''
    const bare = { ...job, part: job.part.slice(marker.length).trimEnd() }
    const { maxOutputTokens } = resolveLlmPolicy('counselor.check')
    const answer = await callClaude({
      ...rewritePrompt(bare, lang),
      feature: 'counselor.check',
      label: 'counselor-check',
      maxTokens: maxOutputTokens,
      timeoutMs: limitMs,
      retryOnTransportError: false,
      abortSignal: AbortSignal.any([signal, AbortSignal.timeout(limitMs)]),
    })
    if (answer.stopReason === 'max_tokens') return null
    const text = fitRewrite(answer.text, bare)
    return text && `${marker}${text}`
  }
}
