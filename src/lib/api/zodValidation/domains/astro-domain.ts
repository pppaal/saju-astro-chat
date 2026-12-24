/**
 * Astrology Domain Zod Schemas
 * Type-safe validation for all Astrology-related data structures
 */

import { z } from 'zod'

// ============ Core Enums ============

export const zodiacSignSchema = z.enum([
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
])

export const aspectTypeSchema = z.enum([
  'conjunction',
  'sextile',
  'square',
  'trine',
  'opposition',
  'semisextile',
  'quincunx',
  'quintile',
  'biquintile',
  'sesquiquadrate',
])

export const astroElementSchema = z.enum(['fire', 'earth', 'air', 'water'])

// ============ Planet Position Records ============

export const planetHousesSchema = z.record(z.string().max(30), z.number().int().min(1).max(12))

export const planetSignsSchema = z.record(z.string().max(30), zodiacSignSchema)

// ============ Transit Aspects ============

export const transitAspectSchema = z.object({
  transitPlanet: z.string().max(30),
  natalPlanet: z.string().max(30),
  aspectType: aspectTypeSchema,
  orb: z.number().min(0).max(15),
  applying: z.boolean().optional(),
  exactDate: z.string().max(30).optional(),
  significance: z.enum(['major', 'minor', 'background']).optional(),
})

// ============ Chat Context Schema ============

export const astroChatContextSchema = z
  .object({
    sunSign: zodiacSignSchema.optional(),
    moonSign: zodiacSignSchema.optional(),
    ascendant: zodiacSignSchema.optional(),
    sunLongitude: z.number().min(0).max(360).optional(),
    moonLongitude: z.number().min(0).max(360).optional(),
    dominantElement: astroElementSchema.optional(),
    planetHouses: planetHousesSchema.optional(),
    planetSigns: planetSignsSchema.optional(),
    activeTransits: z.array(transitAspectSchema).optional(),
  })
  .passthrough()
