// One question and its answer in a saved chat (CounselorChatSession.messages).
//
// Two hands write the same turn: the server when the answer has reached its end
// (the page may be closed by then), and the page when it has shown the answer.
// This is the one rule that lets both write without a double and without a loss:
//   - The question without a full answer at the end of the chat gives way to the
//     answer that comes later.
//   - The same answer to the same question is one turn, whoever writes it twice.
//     The longer text stays, so a part never takes the place of the whole answer.
//   - Everything else is one more turn.

import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import type { OpenTurn } from './cutOffAnswer'

export interface SavedMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp?: string
  sources?: { saju: boolean; astro: boolean }
  /** The answer did not reach its end. */
  incomplete?: boolean
  noCreditUsed?: boolean
  /** On a question whose answer the server may still be writing. */
  openTurn?: OpenTurn
  /** On a question whose answer the server saved: the id its open turn had. */
  turn?: string
}

/** A message as the page sends it: checked for its shape, not yet for who speaks. */
type SentMessage = Omit<SavedMessage, 'role' | 'timestamp' | 'turn'> & {
  role: string
  timestamp?: string | number
}

/** Two answers that begin with the same words are the same answer. */
const SAME_START = 200

const last = Prisma.sql`"messages" -> -1`
const asked = Prisma.sql`"messages" -> -2`

/**
 * Adds one turn to the end of a saved chat of this member, in one UPDATE: two
 * turns that are saved at the same moment never overwrite each other. Returns
 * the number of chats it changed; 0 = this member has no such chat.
 */
export function saveExchange(args: {
  sessionId: string
  userId: string
  /** The question, the answer, or both. */
  messages: SavedMessage[]
  now: Date
  /** For a chat that has no title yet. */
  title?: string | null
  meta?: unknown
}): Promise<number> {
  const { sessionId, userId, messages, now } = args
  const user = messages.find((m) => m.role === 'user')
  const answer = messages.find((m) => m.role === 'assistant')
  const question = user?.content ?? null
  const text = answer?.content ?? null
  const start = Array.from(text ?? '').slice(0, SAME_START)
  const isPart = answer?.incomplete === true
  const added = JSON.stringify(messages)
  const meta = args.meta ? JSON.stringify(args.meta) : null

  const sameQuestion = Prisma.sql`${asked} ->> 'role' = 'user'
             AND ${asked} ->> 'content' = ${question}::text`
  const sameTurn = Prisma.sql`${last} ->> 'role' = 'assistant' AND ${sameQuestion}
             AND (${asked} ->> 'turn' = ${user?.openTurn?.id ?? null}::text
              OR (${text}::text <> ''
                  AND (left(${last} ->> 'content', ${start.length}::int) = ${start.join('')}::text
                    OR starts_with(${text}::text, ${last} ->> 'content'))))`
  // How many messages at the end give way; NULL = the turn is there already.
  const giveWay = Prisma.sql`CASE
            WHEN ${last} ->> 'incomplete' = 'true' AND ${sameQuestion} THEN 2
            WHEN ${last} ->> 'role' = 'user' AND ${last} ->> 'content' = ${question}::text THEN 1
            WHEN ${sameTurn}
            THEN CASE WHEN ${isPart}::boolean
                        OR COALESCE(length(${text}::text), 0) <= length(${last} ->> 'content')
                      THEN NULL ELSE 2 END
            ELSE 0 END`
  const list = Prisma.sql`COALESCE("messages", '[]'::jsonb)`
  const next = Prisma.sql`CASE ${giveWay}
            WHEN 0 THEN ${list} || ${added}::jsonb
            WHEN 1 THEN (${list} - (-1)) || ${added}::jsonb
            WHEN 2 THEN (${list} - (-1) - (-1)) || ${added}::jsonb
            ELSE ${list} END`
  return prisma.$executeRaw`
          UPDATE "CounselorChatSession"
          SET "messages" = ${next},
              "messageCount" = jsonb_array_length(${next}),
              "lastMessageAt" = ${now},
              "updatedAt" = ${now},
              "title" = COALESCE("title", ${args.title ?? null}),
              "meta" = COALESCE(CAST(${meta} AS jsonb), "meta")
          WHERE "id" = ${sessionId} AND "userId" = ${userId}
        `
}

/** The full answer to the last time this question was asked in a saved chat, or null. */
export function answerInChat(messages: unknown, question: string): string | null {
  if (!Array.isArray(messages)) return null
  const list = messages as SavedMessage[]
  const at = list.map((m) => m?.role === 'user' && m.content === question).lastIndexOf(true)
  const answer = at < 0 ? undefined : list[at + 1]
  return answer?.role === 'assistant' && !answer.incomplete && answer.content.trim()
    ? answer.content
    : null
}

/** The same, for a chat of this member in the database. null when it cannot be read. */
export async function savedAnswer(
  sessionId: string,
  userId: string,
  question: string
): Promise<string | null> {
  if (!sessionId || !question) return null
  try {
    const chat = await prisma.counselorChatSession.findFirst({
      where: { id: sessionId, userId },
      select: { messages: true },
    })
    return answerInChat(chat?.messages, question)
  } catch {
    return null
  }
}

/**
 * The page saves its whole chat, and that chat ends with a question whose
 * answer it never received. When the chat in the database has the answer, it
 * stays. A question that was asked once more after its answer is a new one.
 */
export function keepSavedAnswer<T extends SentMessage>(incoming: T[], saved: unknown): T[] {
  const n = incoming[incoming.length - 1]?.role === 'assistant' ? 2 : 1
  const turn = incoming.slice(-n)
  const question = turn[0]
  if (question?.role !== 'user' || (n === 2 && !turn[1].incomplete)) return incoming
  if (!Array.isArray(saved)) return incoming
  const answer = answerInChat(saved, question.content)
  if (!answer) return incoming
  const earlier = incoming.slice(0, -n)
  if (answerInChat(earlier, question.content) === answer) return incoming
  const { openTurn: _known, ...asked } = question
  const kept = (saved as T[]).find((m) => m.role === 'assistant' && m.content === answer)!
  return [...earlier, asked as T, kept]
}
