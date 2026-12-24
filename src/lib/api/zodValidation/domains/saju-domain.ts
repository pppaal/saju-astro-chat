/**
 * Saju Domain Zod Schemas
 * Type-safe validation for all Saju-related data structures
 */

import { z } from 'zod'

// ============ Core Enums ============

export const fiveElementSchema = z.enum(['목', '화', '토', '금', '수'])

export const yinYangSchema = z.enum(['양', '음'])

export const sibsinKindSchema = z.enum([
  '비견',
  '겁재',
  '식신',
  '상관',
  '편재',
  '정재',
  '편관',
  '정관',
  '편인',
  '정인',
])

// ============ Core Data Structures ============

export const stemBranchInfoSchema = z.object({
  name: z.string().min(1).max(10),
  element: fiveElementSchema,
  yin_yang: yinYangSchema,
  yinYang: yinYangSchema.optional(),
  graphId: z.string().max(40).optional(),
  elementGraphId: z.string().max(40).optional(),
})

export const ganjiSchema = z.object({
  stem: z.string().min(1).max(4),
  branch: z.string().min(1).max(4),
  ganjiGraphId: z.string().max(40).optional(),
})

// ============ Pillar Structures ============

export const pillarGanjiDataSchema = z.object({
  name: z.string().min(1).max(10),
  element: fiveElementSchema,
  yin_yang: yinYangSchema,
  sibsin: z.union([sibsinKindSchema, z.string().max(20)]),
  graphId: z.string().max(40).optional(),
  elementGraphId: z.string().max(40).optional(),
})

export const jijangganSlotSchema = z.object({
  name: z.string().max(10).optional(),
  sibsin: z.union([sibsinKindSchema, z.string().max(20)]).optional(),
  graphId: z.string().max(40).optional(),
})

export const jijangganDataSchema = z.object({
  chogi: jijangganSlotSchema.optional(),
  junggi: jijangganSlotSchema.optional(),
  jeonggi: jijangganSlotSchema.optional(),
})

export const pillarDataSchema = z.object({
  heavenlyStem: pillarGanjiDataSchema,
  earthlyBranch: pillarGanjiDataSchema,
  jijanggan: jijangganDataSchema,
  ganjiGraphId: z.string().max(40).optional(),
})

// ============ Five Elements Distribution ============

export const fiveElementsDistributionSchema = z.object({
  wood: z.number().min(0).max(100),
  fire: z.number().min(0).max(100),
  earth: z.number().min(0).max(100),
  metal: z.number().min(0).max(100),
  water: z.number().min(0).max(100),
})

// ============ Simplified Chat Context Schema ============

export const sajuChatContextSchema = z
  .object({
    dayMaster: z.union([z.string().max(10), stemBranchInfoSchema]).optional(),
    dayMasterElement: fiveElementSchema.optional(),
    dayMasterGraphId: z.string().max(40).optional(),
    dayMasterElementGraphId: z.string().max(40).optional(),
    pillars: z
      .object({
        year: z.union([ganjiSchema, pillarDataSchema]).optional(),
        month: z.union([ganjiSchema, pillarDataSchema]).optional(),
        day: z.union([ganjiSchema, pillarDataSchema]).optional(),
        time: z.union([ganjiSchema, pillarDataSchema]).optional(),
      })
      .optional(),
    fiveElements: fiveElementsDistributionSchema.optional(),
    yongsin: z
      .object({
        primary: fiveElementSchema.optional(),
        secondary: fiveElementSchema.optional(),
      })
      .optional(),
    geokguk: z.string().max(50).optional(),
    currentDaeun: z.string().max(20).optional(),
    currentSaeun: z.string().max(20).optional(),
  })
  .passthrough()
