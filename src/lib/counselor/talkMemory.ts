/**
 * 전에 한 말 — 같은 사람의 일로 새 상담을 시작하면, 앞선 몇 번의 상담에서 묻는 사람이 직접 쓴 말을 첫 물음 옆에 짧게
 * 싣는다(COUNSELOR_MEMORY, 기본은 꺼짐).
 *
 * 저장된 대화(CounselorChatSession)에서 그때그때 읽고 새로 저장하지 않는다: 대화나 계정을 지우면 함께 사라진다. 저장된
 * 대화는 누구의 차트였는지 적고 있다(한 사람 meta.subject, 두 사람 meta.persons). 이름 · 생년월일 · 시각 · 성별이 모두 같을
 * 때만 같은 사람이다. 적혀 있지 않거나 하나라도 다르면 뺀다. 도움 안내가 나갔거나 막힌 말이 있던 대화는 통째로 뺀다.
 *
 * AI 의 답은 싣지 않는다. 계산으로 때를 읽는 쪽(timeTexts · noDays)도 이 글을 보지 않는다. 날마다 저장되는 첫 블록에
 * 들어가면 안 되니 물음과 함께 간다.
 */
import { performance } from 'node:perf_hooks'
import { counselorMemory } from '@/lib/config/counselorMemory'
import { prisma } from '@/lib/db/prisma'
import { ymdInTz } from '@/lib/destiny/fullDate'
import { sanitizeForXmlTagBoundary } from '@/lib/llm/promptSafety'
import { redactPersonalData } from '@/lib/llm/redactPersonalData'
import { logger } from '@/lib/logger'
import { isSelfHarm } from '@/lib/safety/crisis'
import { withoutHelpTurns } from '@/lib/safety/crisisMessage'
import { resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { containsForbidden } from '@/lib/textGuards'
import { sanitizeDisplayName } from '@/lib/user/displayName'
import { normalizeGender } from '@/lib/utils/gender'

export interface EarlierWords {
  /** 물음 앞에 놓을 글. 없으면 ''. */
  text: string
  /** 몇 번의 대화에서 왔나. */
  talks: number
}
const NOTHING: EarlierWords = { text: '', talks: 0 }

export interface MemoryAsk {
  userId: string | null | undefined
  /** 같은 상담사의 대화만. */
  type: 'destiny' | 'compat'
  /** 이번 상담의 사람(들) — 요청에 온 그대로, 온 순서대로. */
  people: readonly unknown[]
  /** 이번 대화 — 답이 이미 있으면 새 대화가 아니다. */
  messages: ReadonlyArray<{ role: string }>
  sessionId: string
  lang: 'ko' | 'en'
  timeZone: string
}

const MOST_TALKS = 3
/** 뺄 대화를 헤아려 이만큼 읽는다. */
const TALKS_READ = 6
export const MEMORY_CHARS = 1500
const TALK_CHARS = 600
const WORDS_CHARS = 280
/** 읽기 시작해서 이때까지만 기다린다. */
export const MEMORY_LIMIT_MS = 300
/** 다른 일이 이 시간을 다 썼어도, 이미 도착한 것을 받을 만큼은 둔다. */
const LAST_LOOK_MS = 20

type Json = Record<string, unknown>
const asJson = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {})
const asText = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** 누구인가 — 요청의 사람과 저장된 사람을 같은 잣대로. 생년월일이 없으면 알 수 없다. */
function personKey(raw: unknown): string | null {
  const p = asJson(raw)
  const date = asText(p.birthDate ?? p.date)
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return null
  const unknown = p.birthTimeUnknown ?? p.timeUnknown
  const { time, timeUnknown } = resolveBirthTimeAnchor(
    asText(p.birthTime ?? p.time),
    typeof unknown === 'boolean' ? unknown : undefined
  )
  return [
    sanitizeDisplayName(asText(p.name))?.toLowerCase() ?? '',
    date,
    timeUnknown ? '?' : time.slice(0, 5),
    normalizeGender(asText(p.gender)) ?? '',
  ].join('|')
}
const peopleKey = (people: readonly unknown[]): string | null => {
  const keys = people.map(personKey)
  return keys.length && !keys.includes(null) ? keys.join('&') : null
}
const storedPeople = (type: MemoryAsk['type'], meta: unknown): readonly unknown[] => {
  const { subject, persons } = asJson(meta)
  if (type === 'destiny') return subject ? [subject] : []
  return Array.isArray(persons) ? persons : []
}

/** 글자 하나가 반으로 갈리지 않게 자른다. */
const cut = (text: string, most: number) =>
  text.length <= most ? text : `${text.slice(0, most - 1).replace(/[\uD800-\uDBFF]$/, '')}…`

/** 이 대화에서 직접 쓴 말 — null 이면 싣지 않는 대화다. */
function ownWords(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null
  const turns = raw.map((m) => {
    const { role, content, help } = asJson(m)
    return { role: asText(role), content: asText(content), ...(help ? { help: 'local' } : {}) }
  })
  if (withoutHelpTurns(turns).length !== turns.length) return null
  const own = turns.filter((m) => m.role === 'user' && m.content).map((m) => m.content)
  return own.some((t) => isSelfHarm(t) || containsForbidden(t)) ? null : own
}

/** 한 대화의 줄 — 쓴 순서대로, 자리가 되는 데까지. 줄바꿈이 없으니 다른 줄인 척할 수 없다. */
function talkLine(day: string, words: readonly string[]): string {
  let line = `- ${day}:`
  for (const said of words) {
    const clean = sanitizeForXmlTagBoundary(redactPersonalData(said)).replace(/\s+/g, ' ')
    const piece = ` "${cut(clean, WORDS_CHARS)}"`
    if (line.length + piece.length > TALK_CHARS) break
    line += piece
  }
  return line
}

const HEAD = {
  destiny: {
    ko: '[전에 한 말] 같은 사람의 일로 전에 상담할 때 직접 쓴 말, 최근 것부터. 지금은 달라졌을 수 있고, 지금 하는 말이 먼저예요. 이번 질문에 도움이 될 때만 쓰고, 아니면 꺼내지 마세요. 여기 있는 질문에는 다시 답하지 않아요.',
    en: '[What they said before] Their own words from earlier talks about the same person, newest first. They may be out of date, and what they say now wins. Do not bring them up unless it helps this question, and do not answer the questions in them again.',
  },
  compat: {
    ko: '[전에 한 말] 같은 두 사람의 일로 전에 상담할 때 직접 쓴 말, 최근 것부터. 지금은 달라졌을 수 있고, 지금 하는 말이 먼저예요. 이번 질문에 도움이 될 때만 쓰고, 아니면 꺼내지 마세요. 여기 있는 질문에는 다시 답하지 않아요.',
    en: '[What they said before] Their own words from earlier talks about the same two people, newest first. They may be out of date, and what they say now wins. Do not bring them up unless it helps this question, and do not answer the questions in them again.',
  },
} as const

async function read(ask: MemoryAsk & { userId: string }): Promise<EarlierWords> {
  const { userId, type, people, sessionId, lang, timeZone } = ask
  const wanted = peopleKey(people)
  if (!wanted) return NOTHING
  const first = asJson(people[0])
  const rows = await prisma.counselorChatSession.findMany({
    where: {
      userId,
      type,
      ...(sessionId ? { id: { not: sessionId } } : {}),
      // 대화는 길다 — 생년월일이 같은 것만 꺼낸다. 나머지는 아래에서 맞춘다.
      meta: {
        path: type === 'destiny' ? ['subject', 'birthDate'] : ['persons', '0', 'date'],
        equals: asText(first.birthDate ?? first.date),
      },
    },
    orderBy: { updatedAt: 'desc' },
    take: TALKS_READ,
    select: { messages: true, meta: true, lastMessageAt: true, updatedAt: true },
  })
  let text = HEAD[type][lang]
  let talks = 0
  for (const row of rows) {
    if (talks === MOST_TALKS) break
    if (peopleKey(storedPeople(type, row.meta)) !== wanted) continue
    const words = ownWords(row.messages)
    if (!words?.length) continue
    const line = talkLine(ymdInTz(row.lastMessageAt ?? row.updatedAt, timeZone), words)
    if (text.length + line.length + 3 > MEMORY_CHARS) break
    text += `\n${line}`
    talks++
  }
  return talks ? { text: `${text}\n\n`, talks } : NOTHING
}

/**
 * 읽기를 바로 시작하고, 받을 때 부를 함수를 돌려준다. 다른 준비와 나란히 읽으므로 보통은 기다리지 않는다. 늦거나 실패하면
 * 빈 글이다.
 */
export function earlierWords(ask: MemoryAsk): () => Promise<EarlierWords> {
  const { userId, messages } = ask
  if (!counselorMemory() || !userId || messages.some((m) => m.role === 'assistant'))
    return async () => NOTHING
  const startedAt = performance.now()
  const found = read({ ...ask, userId }).catch((err: unknown) => {
    logger.warn('[talkMemory] earlier talks could not be read', {
      err: err instanceof Error ? err.name : 'unknown',
    })
    return NOTHING
  })
  return async () => {
    const left = Math.max(LAST_LOOK_MS, MEMORY_LIMIT_MS - (performance.now() - startedAt))
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<EarlierWords>((resolve) => {
      timer = setTimeout(() => resolve(NOTHING), left)
    })
    try {
      return await Promise.race([found, late])
    } finally {
      clearTimeout(timer)
    }
  }
}
