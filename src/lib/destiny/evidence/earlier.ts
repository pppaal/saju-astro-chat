/**
 * 앞선 대화에서 이번 요청에 안 보이는 부분(순수) — 긴 답은 줄여 싣고(counselor/priorAnswer), 궁합은 최근 몇 개만 싣는다.
 * 그때 잘린 것 가운데 묻는 사람이 한 말과, 우리 답에서 때를 말한 문장을 따로 적는다: 앞의 것은 사실이고 뒤의 것은 확인된
 * 적 없는 풀이다. 보이는 것은 되풀이하지 않는다 — 같은 날짜를 두 번 보면 정해진 일처럼 읽는다.
 *
 * 풀이마다 무엇을 물었을 때의 것인지와 그 뒤에 들은 말을 함께 적는다. '이직이 아니라 회사가 옮겨 가는 거예요' 가 그 풀이
 * 바로 아래 있으면 틀린 전제가 보인다. 바로잡는 말을 낱말로 찾아 풀이를 지우지는 않는다: 놓친 것은 옳은 풀이처럼 남고,
 * 잘못 찾으면 옳은 것이 사라진다. 가장 새 말은 바로 아래의 질문이라 여기 적지 않는다. 묻는 사람의 턴에 실리는 글이라
 * '제가 한 풀이'라고 적으면 그 사람의 풀이로 읽혀서 상담사라고 적는다.
 */
import { sentencesOf, weightOf } from '@/lib/destiny/priorDates'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { sanitizeForXmlTagBoundary } from '@/lib/llm/promptSafety'
import { redactPersonalData } from '@/lib/llm/redactPersonalData'

type Turn = { role: string; content: unknown }
interface Said {
  role: string
  text: string
}

/** 풀이는 새 것부터 이만큼, 답 하나에서는 이만큼. */
const MOST_READ_CHARS = 1_500
const MOST_PER_ANSWER = 700
const MOST_PER_SENTENCE = 240
/** 풀이에 붙이는 물음과 들은 말 — 온전한 말은 대화나 앞서 한 말에 있다. */
const MOST_QUOTED = 160
/** 창 밖으로 밀려난 말 — 가장 새 것 넷, 하나는 질문이 받는 길이까지. */
const MOST_OWN = 4
const MOST_OWN_CHARS = 2_000

const cut = (s: string, most: number) => (s.length > most ? `${s.slice(0, most - 1)}…` : s)
/** 줄인 자리 앞까지만 — 줄인 글이 온전한 글 안에 있는지 볼 때. */
const uncut = (s: string) => s.replace(/…$/, '')
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
/** 굵게 표시와 줄바꿈이 달라도 같은 문장으로 보게. */
const plain = (s: string) => s.replace(/\*\*|__/g, '').replace(/\s+/g, '')
const said = (turns: readonly Turn[]): Said[] =>
  turns.flatMap(({ role, content }) =>
    typeof content === 'string' && content.trim() ? [{ role, text: content }] : []
  )

/** 새 것부터 자리가 찰 때까지 담고 처음 순서로 돌려준다. */
function newest(readings: readonly string[], room: number): string[] {
  const kept: string[] = []
  for (const r of [...readings].reverse()) {
    room -= r.length
    if (room < 0) break
    kept.unshift(r)
  }
  return kept
}

/** 때를 말했는데 보내는 대화에 없는 문장. */
function lostDates(answer: string, visible: string, safe: (s: string) => string): string[] {
  let room = MOST_PER_ANSWER
  return sentencesOf(answer).flatMap((sentence) => {
    const text = cut(safe(sentence), MOST_PER_SENTENCE)
    if (!weightOf(sentence) || visible.includes(plain(uncut(text)))) return []
    room -= text.length
    return room < 0 ? [] : [text]
  })
}

/** before: 자르기 전의 앞 대화. sent: 모델에게 실제로 가는 앞 대화. 안 보이는 것이 없으면 ''. */
export function buildEarlierReadings(
  before: readonly Turn[],
  sent: readonly Turn[],
  lang: SheetLang,
  now?: Date
): string {
  // 모델에게 가는 대화와 같은 가림을 지난 글.
  const safe = (s: string) => sanitizeForXmlTagBoundary(redactPersonalData(s, now))
  const L = (en: string, ko: string) => (lang === 'ko' ? ko : en)
  const turns = said(before)
  const seen = (role: string) =>
    said(sent)
      .filter((t) => t.role === role)
      .map((t) => plain(t.text))
      .join('\n')
  const [answers, words] = [seen('assistant'), seen('user')]

  const own = turns
    .filter((t) => t.role === 'user')
    .map((t) => cut(safe(oneLine(t.text)), MOST_OWN_CHARS))
    .filter((t) => !words.includes(plain(uncut(t))))
    .slice(-MOST_OWN)
  const readings = turns.flatMap((t, i): string[] => {
    const dates = t.role === 'assistant' ? lostDates(t.text, answers, safe) : []
    if (!dates.length) return []
    const quoted = (at: number) =>
      turns[at]?.role === 'user' ? cut(safe(oneLine(turns[at].text)), MOST_QUOTED) : ''
    const [asked, then] = [quoted(i - 1), quoted(i + 1)]
    return [
      [
        `- ${asked ? `${L('Asked', '물음')}: ${asked}` : L('Asked: not kept', '물음: 남아 있지 않음')}`,
        `  ${L('Reading', '풀이')}: ${dates.join(' / ')}`,
        ...(then ? [`  ${L('Then they said', '그 뒤 들은 말')}: ${then}`] : []),
      ].join('\n'),
    ]
  })
  const blocks = [
    [
      L(
        '[What the person asking said earlier, no longer above]',
        '[묻는 사람이 앞서 한 말, 위에 안 보이는 것]'
      ),
      own.map((t) => `- ${t}`),
    ],
    [
      L(
        "[The counselor's earlier readings (not confirmed facts), no longer above]",
        '[앞서 상담사가 한 풀이(확인된 사실 아님), 위에 안 보이는 것]'
      ),
      newest(readings, MOST_READ_CHARS),
    ],
  ] as const
  return blocks
    .filter(([, lines]) => lines.length)
    .map(([head, lines]) => `${[head, ...lines].join('\n')}\n\n`)
    .join('')
}
