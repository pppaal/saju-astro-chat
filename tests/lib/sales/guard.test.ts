// What the sales AI can reach. It counts, writes sentences for the admin and picks a written card. It must not be able
// to touch a price, a credit, a payment, a refund, a member, a sign-in or the consent rules. So every file of it may
// import only what is listed here, and no file writes to the database, except the lines of AdminAuditLog.
//
// A new import fails until somebody has thought about it: reading is fine, writing is not.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import * as words from '@/app/admin/sales/words'
import { PLACE_NAME, PRODUCT_NAME, STEP_NAME } from '@/lib/sales/prompt'

const ROOT = path.resolve(__dirname, '..', '..', '..')
const inside = (folder: string) =>
  readdirSync(path.join(ROOT, folder))
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => `${folder}/${name}`)
const FILES = [
  ...inside('src/lib/sales'),
  ...inside('src/app/admin/sales'),
  'src/app/api/admin/sales/route.ts',
  'src/app/api/cron/sales-ai/route.ts',
  'src/app/api/next-card/route.ts',
  'src/components/site/NextCard.tsx',
]

/** Any name, because the module holds constants, types, drawing or reading only. */
const WHOLE = [
  'node:crypto',
  'next',
  'next/server',
  'next/link',
  'react',
  'zod',
  '@prisma/client',
  '@/lib/logger',
  '@/lib/social/dayKey',
  '@/lib/config/creditCosts',
  '@/lib/config/llm-policy',
  '@/lib/destiny/yearReport/config',
  '@/lib/metrics/funnelEventTypes',
  '@/lib/admin/businessDay',
  '@/lib/admin/stripeEvents',
  '@/lib/api/errorHandler',
  '@/lib/api/middleware',
  '@/lib/rateLimit',
  '@/lib/request-ip',
  '@/lib/security/timingSafe',
  '@/components/site/nextSteps',
]
/** Only these names. */
const SOME: Record<string, string[]> = {
  '@/lib/db/prisma': ['prisma', 'Prisma'],
  '@/lib/auth/adminAudit': ['logAdminAction'],
  '@/lib/auth/admin': ['getAdminEmails'],
  '@/lib/admin/packRefunds': ['findPackRefunds'],
  '@/lib/admin/realUser': ['realUserWhere'],
  '@/lib/config/pricing': ['CREDIT_PACKS'],
  '@/lib/config/signupBonus': ['SIGNUP_BONUS_CREDITS', 'signupQuestions'],
  '@/lib/stripe/eventRefs': ['readCheckoutRefs'],
  '@/lib/metrics/trackFunnel': ['FunnelEvent'],
  '@/lib/metrics/trackFunnelEvent': ['trackFunnelEvent'],
  '@/lib/llm/claude': ['callClaude', 'extractJsonObject', 'isClaudeAvailable'],
  '@/lib/cache/redis-cache': [
    'cacheDel',
    'cacheDelIfValue',
    'cacheGetManyResult',
    'cacheIncrBy',
    'cacheSetIfLocked',
    'cacheSetNx',
  ],
  'next-auth/react': ['useSession'],
}

interface Import {
  from: string
  names: string[]
}
function importsOf(source: string): Import[] {
  const found: Import[] = []
  for (const [, clause, from] of source.matchAll(
    /(?:import|export)\s+(?:type\s+)?([\w*{}\s,$]*?)\s*from\s*['"]([^'"]+)['"]/g
  )) {
    const names = clause
      .replace(/[{}]/g, ' ')
      .split(',')
      .map(
        (name) =>
          name
            .trim()
            .replace(/^type\s+/, '')
            .split(/\s+as\s+/)[0]
      )
      .filter(Boolean)
    found.push({ from, names })
  }
  for (const [, from] of source.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm))
    found.push({ from, names: ['*'] })
  for (const [, from] of source.matchAll(/(?:import|require)\s*\(\s*['"]([^'"]+)['"]/g))
    found.push({ from, names: ['*'] })
  return found
}

const WRITES =
  /\.(?:create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany)\s*\(\s*\{|\$executeRaw|\$transaction|\b(?:INSERT INTO|DELETE FROM|TRUNCATE|DROP TABLE|ALTER TABLE)\b|\bUPDATE\s+"/

function faultsIn(source: string): string[] {
  const faults = importsOf(source).flatMap(({ from, names }) => {
    // Its own files and the parts of the page beside it.
    if (/^\.{1,2}\/[\w./-]+$/.test(from) || from.startsWith('@/lib/sales/')) return []
    if (WHOLE.includes(from)) return []
    const some = SOME[from]
    if (!some) return [from]
    return names.filter((name) => !some.includes(name)).map((name) => `${from} ${name}`)
  })
  return WRITES.test(source) ? [...faults, 'writes'] : faults
}

describe('the files of the sales AI', () => {
  it('are all here', () => {
    for (const file of FILES) expect(existsSync(path.join(ROOT, file)), file).toBe(true)
    expect(FILES.length).toBeGreaterThan(15)
  })

  it.each(FILES)('%s reaches nothing it must not', (file) => {
    expect(faultsIn(readFileSync(path.join(ROOT, file), 'utf8'))).toEqual([])
  })

  it('a file outside its folder that it uses by a short path is a screen part, not a way out', () => {
    const outside = FILES.flatMap((file) =>
      importsOf(readFileSync(path.join(ROOT, file), 'utf8'))
        .filter(({ from }) => from.startsWith('.'))
        .map(({ from }) => path.join(path.dirname(file), from))
    ).filter((target) => !/^src\/(?:lib\/sales|app\/admin\/sales)\//.test(target))
    for (const target of outside)
      expect(target).toMatch(/^src\/(?:components\/site|app\/admin)\/[\w.-]+$/)
  })
})

describe('the guard itself', () => {
  it.each([
    `import { chargeCredits } from '@/lib/credits/charge'`,
    `import type { Pack } from '@/lib/payments/packs'`,
    `import { CREDIT_PACKS, setPack } from '@/lib/config/pricing'`,
    `import {\n  cacheGetManyResult,\n  cacheSet,\n} from '@/lib/cache/redis-cache'`,
    `import * as cache from '@/lib/cache/redis-cache'`,
    `export { refundCreditsOnce } from '@/lib/credits/refund'`,
    `import '@/lib/stripe/client'`,
    `const x = await import('@/lib/credits/charge')`,
    `await prisma.user.update({ where: {} })`,
    `await prisma.$executeRaw\`x\``,
    `await db.$queryRaw\`UPDATE "User" SET "role" = 1\``,
  ])('would see %s', (source) => expect(faultsIn(source)).not.toEqual([]))
})

describe('what visitors can get of it', () => {
  it('the public route takes the cards and nothing else out of the store', () => {
    const source = readFileSync(path.join(ROOT, 'src/app/api/next-card/route.ts'), 'utf8')
    const taken = importsOf(source).filter(({ from }) =>
      /^@\/lib\/sales\/(?!types|cards)/.test(from)
    )
    expect(taken).toEqual([{ from: '@/lib/sales/store', names: ['servedCards'] }])
  })

  it('no secret, address or model name in the files', () => {
    for (const file of FILES) {
      const source = readFileSync(path.join(ROOT, file), 'utf8')
      expect(source, file).not.toMatch(/claude-(?:haiku|sonnet|opus)|sk-ant|@gmail|@naver/i)
    }
  })
})

describe('names', () => {
  it('the AI calls products, places and steps what the page calls them', () => {
    expect(PRODUCT_NAME).toEqual(words.PRODUCT_NAME)
    expect(PLACE_NAME).toEqual(words.PLACE_NAME)
    expect(STEP_NAME).toEqual(words.STEP_NAME)
  })
})
