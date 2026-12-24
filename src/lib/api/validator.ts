/**
 * What is left of an older layer of input checks. Two routes still take these from here.
 * New checks go to zodValidation/.
 */
import { z } from 'zod'
import { LIMITS } from '@/lib/validation/patterns'

/** One message of a conversation, as the couple counselor gets it from the page. */
export type ChatMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/** Tarot prefetch request */
export const TarotPrefetchSchema = z.object({
  categoryId: z.string().min(1).max(LIMITS.ID),
  spreadId: z.string().min(1).max(LIMITS.ID),
})
