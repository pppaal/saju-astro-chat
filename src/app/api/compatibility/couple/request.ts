/** What the three couple routes accept. Everything that ends up in a sentence is checked here. */
import { z } from 'zod'
import { createPublicStreamGuard, type MiddlewareOptions } from '@/lib/api/middleware'
import {
  dateSchema,
  latitudeSchema,
  longitudeSchema,
  timezoneSchema,
} from '@/lib/api/zodValidation/common'
import type {
  CoupleReportRequest,
  CoupleShareRequest,
  CoupleUndoRequest,
} from '@/lib/compatibility/coupleReport/types'

const NAME_LENGTH = 40
/** Where a day begins first, it does so fourteen hours before UTC. */
const FIRST_ZONE_MS = 14 * 60 * 60 * 1000
const hasBegun = (date: string) => Date.parse(date) <= Date.now() + FIRST_ZONE_MS

/** Whoever types "maya" or "o'neil" still reads a proper name in every sentence. "JJ" stays "JJ". */
const withCapitals = (name: string) =>
  name === name.toLowerCase()
    ? name.replace(/(^[dlo]['’]|^|[ -])(?=\p{Script=Latin})\p{Ll}/gu, (start) =>
        start.toUpperCase()
      )
    : name

/** Letters of every script, digits and what stands inside a name. Drops line breaks and pictures. */
const nameSchema = z
  .string()
  .max(200)
  .transform((name) => {
    const letters = name.replace(/[^\p{L}\p{M}\p{N} .,'’&-]+/gu, ' ').replace(/\s+/g, ' ')
    const short = letters.trim().slice(0, NAME_LENGTH).trim()
    return /[\p{L}\p{N}]/u.test(short) ? withCapitals(short) : null
  })

export const personSchema = z.object({
  name: nameSchema.nullish().transform((name) => name ?? null),
  birthDate: dateSchema.refine(hasBegun),
  birthTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullish()
    .transform((time) => time ?? null),
  place: z
    .object({
      label: z.string().trim().max(120),
      latitude: latitudeSchema,
      longitude: longitudeSchema,
      timeZone: timezoneSchema,
    })
    .nullish()
    .transform((place) => place ?? null),
})

export const tokenSchema = z.string().regex(/^[\w-]{8,64}$/)

const twoPeople = z.object({
  kind: z.enum(['dating', 'married', 'crush', 'friends']),
  first: personSchema,
  second: z.union([z.object({ invite: tokenSchema }), personSchema]),
  timeZone: timezoneSchema,
})
const oneInvite = z.object({
  what: z.literal('invite'),
  kind: z.enum(['dating', 'married', 'friends']),
  person: personSchema,
  agreed: z.literal(true),
})

/** Which link, and the proof that this browser made it. */
const ownLink = z.object({ token: tokenSchema, undo: z.string().min(16).max(64) })

export const reportRequestSchema: z.ZodType<CoupleReportRequest, unknown> = twoPeople

export const shareRequestSchema: z.ZodType<CoupleShareRequest, unknown> = z.discriminatedUnion(
  'what',
  [
    twoPeople.extend({
      what: z.literal('result'),
      sealedDates: z.string().max(60_000).nullish(),
      again: ownLink.nullish(),
    }),
    oneInvite,
  ]
)

export const undoRequestSchema: z.ZodType<CoupleUndoRequest, unknown> = ownLink

/** A free page: anybody may ask, so often a minute from one address, and never with a huge body. */
export const openToAll = (route: string, limit: number): MiddlewareOptions => ({
  ...createPublicStreamGuard({ route, limit, windowSeconds: 60 }),
  maxBodyBytes: 100_000,
})

/** The checked body, or null when it is no JSON or something in it is wrong. */
export async function readBody<Body>(
  req: Request,
  schema: z.ZodType<Body, unknown>
): Promise<Body | null> {
  const json = await req.json().catch(() => null)
  const { success, data } = schema.safeParse(json)
  return success ? data : null
}
