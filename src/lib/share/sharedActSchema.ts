import { z } from 'zod'
import { KIND_IDS } from '@/lib/calendar-engine/plain/dayKindRules'

/** The kind and the name of a day as a link may hold them (SharedAct). Anything else in it is dropped. */
export const sharedActSchema = z.object({
  kind: z.enum([...KIND_IDS, 'any']),
  side: z.enum(['do', 'leave']),
  title: z.string().trim().min(1).max(80),
  young: z.literal(true).optional(),
})
