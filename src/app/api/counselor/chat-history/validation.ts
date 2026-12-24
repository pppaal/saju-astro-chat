// validation.ts
// Zod schemas for counselor chat-history endpoint

import { z } from 'zod'
import { openTurnSchema } from '@/lib/api/zodValidation/user'

/**
 * Chat message schema
 */
export const ChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  timestamp: z.string(),
  /** The answer did not reach its end. */
  incomplete: z.boolean().optional(),
  /** The answer that broke off cost no credit. */
  noCreditUsed: z.boolean().optional(),
  /** On a question whose answer the server may still be writing. */
  openTurn: openTurnSchema.optional(),
})

/**
 * GET query parameters schema
 */
export const GetChatHistorySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(5),
})

/**
 * POST request body schema (add message)
 */
export const PostChatHistorySchema = z
  .object({
    // Client-supplied id is allowed (compat unifies the id with the server's
    // x-session-id so the charge-time safety-net row and the client's content
    // land on the *same* row). Bound the length since clients now create ids.
    sessionId: z.string().max(128).optional(),
    locale: z.enum(['ko', 'en']).default('ko'),
    // 길이 상한 — 무경계 z.string() 은 인증 사용자가 임의 크기 행을 무한 적재할
    // 수 있는 저장소/DoS 표면이다. 채팅 한 턴 기준 넉넉하되 유한하게 제한.
    userMessage: z.string().max(20000).optional(),
    assistantMessage: z.string().max(100000).optional(),
    /** What the chat says below an answer that broke off. */
    incomplete: z.boolean().optional(),
    noCreditUsed: z.boolean().optional(),
    openTurn: openTurnSchema.optional(),
    // Service discriminator. Existing destiny clients omit this and the
    // server defaults to 'destiny'. Compat clients send 'compat'.
    type: z.enum(['destiny', 'compat']).optional(),
    // Opt-in: when sessionId is provided but the row doesn't exist yet, create
    // it with that id (upsert) instead of 404. Used by compat, whose session id
    // is minted server-side (x-session-id) and may not have a row yet if the
    // charge-time safety-net hasn't run. Without this flag the route keeps its
    // original "unknown id → 404" guard against arbitrary id injection.
    create: z.boolean().optional(),
    // Type-specific persisted context. Compat sends a couple snapshot
    // (persons + person*Saju + person*Astro) on the *first* save so the
    // past-chat link can restore the chart without re-fetching.
    meta: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((data) => data.userMessage || data.assistantMessage, {
    message: 'At least one message (userMessage or assistantMessage) is required',
  })

/**
 * PATCH request body schema (update session metadata)
 */
export const PatchChatHistorySchema = z.object({
  sessionId: z.string().min(1, 'Session ID is required'),
  summary: z.string().optional(),
  keyTopics: z.array(z.string()).optional(),
})

export type ChatMessage = z.infer<typeof ChatMessageSchema>
