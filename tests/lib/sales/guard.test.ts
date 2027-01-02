// What the sales AI can reach. It counts, writes sentences for the admin and picks a written card. It must not be able
// to touch a price, a credit, a payment, a refund, a member, a sign-in or the consent rules. So every file of it may
// import only what is listed here, and no file writes to the database, except the lines of AdminAuditLog.
//
// A new import fails until somebody has thought about it: reading is fine, writing is not.
//
// And what it must not listen to: likes, followers and people who do not follow us are shown on the page and never reach
// the AI, the limits or the verdicts. The rest of the site asks the store by function and never reads its key.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/prisma', () => ({ prisma: {} }))

import { madeUpReport } from './madeUpReport'
import { madeUpState } from './madeUpState'
import { possibleOrders } from '@/lib/sales/workOrders'
import { salesFacts } from '@/lib/sales/prompt'
import type { ReachNetworkDay, ReachView } from '@/lib/social/reach/types'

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
  '@/lib/metrics/funnelOnce': ['firstInTab'],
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
/** Only these names, and only in files whose path matches. */
const ONLY_IN: Record<string, { names: string[]; files: RegExp }> = {
  // The payment provider and the check of our prices: looked at, never changed (see below).
  '@/lib/stripe/client': { names: ['getStripeOrNull'], files: /\/payWindows\.ts$/ },
  '@/lib/admin/paymentsConfigCheck': {
    names: ['runPaymentsConfigCheck', 'PaymentsConfigReport', 'PriceIssue', 'StripeReadOnly'],
    files: /\/payWindows\.ts$/,
  },
  // Answers that are missing. Giving credits back is somewhere else.
  '@/lib/credits/reconcileActivity': {
    names: ['findOrphanedCharges', 'OrphanedCharge'],
    files: /\/answers\.ts$/,
  },
  // How many people our posts reach: the page only.
  '@/lib/social/reach/types': {
    names: ['ReachDay', 'ReachNetworkDay', 'ReachView'],
    files: /^src\/(?:lib\/sales\/types\.ts|app\/admin\/sales\/)/,
  },
  '@/lib/social/reach/numbers': {
    names: ['readReach'],
    files: /^src\/app\/api\/admin\/sales\/route\.ts$/,
  },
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

function faultsIn(source: string, file = ''): string[] {
  const faults = importsOf(source).flatMap(({ from, names }) => {
    // Its own files and the parts of the page beside it.
    if (/^\.{1,2}\/[\w./-]+$/.test(from) || from.startsWith('@/lib/sales/')) return []
    if (WHOLE.includes(from)) return []
    const only = ONLY_IN[from]
    if (only && !only.files.test(file)) return [from]
    const some = only?.names ?? SOME[from]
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
    expect(faultsIn(readFileSync(path.join(ROOT, file), 'utf8'), file)).toEqual([])
  })

  it('a file outside its folder that it uses by a short path is a screen part, not a way out', () => {
    const outside = FILES.flatMap((file) =>
      importsOf(readFileSync(path.join(ROOT, file), 'utf8'))
        .filter(({ from }) => from.startsWith('.'))
        .map(({ from }) => path.join(path.dirname(file), from))
    ).filter((target) => !/^src\/(?:lib\/sales|app\/admin\/sales)\//.test(target))
    for (const target of outside)
      expect(target).toMatch(
        /^src\/(?:(?:components\/site|app\/admin)\/[\w.-]+|app\/admin\/social\/toonLook)$/
      )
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
    `import { getStripeOrNull } from '@/lib/stripe/client'`,
    `import { readReach } from '@/lib/social/reach/numbers'`,
  ])('would see %s', (source) =>
    expect(faultsIn(source, 'src/lib/sales/prompt.ts')).not.toEqual([])
  )

  it('a name that is free in one file is not free in all its neighbours', () => {
    const source = `import { getStripeOrNull, getStripeOrThrow } from '@/lib/stripe/client'`
    expect(faultsIn(source, 'src/lib/sales/payWindows.ts')).toEqual([
      '@/lib/stripe/client getStripeOrThrow',
    ])
  })

  it('no list lets money, sign-in, consent or a calculation in', () => {
    const open = [...WHOLE, ...Object.keys(SOME), ...Object.keys(ONLY_IN)]
    const allowed = [
      // Prices and rules as constants, and a secret that is compared.
      '@/lib/auth/adminAudit',
      '@/lib/auth/admin',
      '@/lib/stripe/eventRefs',
      '@/lib/stripe/client',
      '@/lib/credits/reconcileActivity',
      '@/lib/destiny/yearReport/config',
      '@/lib/security/timingSafe',
    ]
    for (const from of open.filter((name) => !allowed.includes(name)))
      expect(from).not.toMatch(
        /\/(?:credits|payments?|stripe|auth|consent|privacy|security|saju|astrology|calendar-engine|destiny|compatibility|tarot|counselor)\//
      )
  })
})

/** Without comments: they may say what is left out. */
const codeOf = (file: string) =>
  readFileSync(path.join(ROOT, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/.*$/gm, '$1')

describe('the payment provider is only looked at', () => {
  it('every call to it is a list or a single look', () => {
    for (const file of FILES) {
      const code = codeOf(file)
      if (!code.includes('@/lib/stripe/client')) continue
      const calls = [...code.matchAll(/\b(?:stripe|client)(?:\??\.\w+)*\??\.(\w+)\s*\(/g)]
      for (const [call, last] of calls)
        expect(['list', 'retrieve'], `${file}: ${call}`).toContain(last)
    }
  })
})

// ── What it must not listen to ────────────────────────────────────────────────

/** Everything that counts, decides, judges or writes for the AI. types.ts also holds the shape of the page. */
const THINKING = inside('src/lib/sales').filter((file) => !file.endsWith('/types.ts'))
const VANITY =
  /follower|stranger|\blikes?\b|\bhearts?\b|readReach|ReachView|팔로워|좋아요 ?수|하트/i

describe('likes, followers and strangers', () => {
  it('stay out of every file that counts, decides or judges', () => {
    expect(THINKING.length).toBeGreaterThan(15)
    for (const file of THINKING) {
      expect(codeOf(file), file).not.toMatch(VANITY)
      for (const { from } of importsOf(readFileSync(path.join(ROOT, file), 'utf8')))
        if (from.startsWith('@/lib/social/')) expect(from, file).toBe('@/lib/social/dayKey')
    }
  })

  it('cannot reach the AI even if somebody puts them into the report', () => {
    const now = new Date('2027-01-18T06:10:00Z')
    const day = Object.fromEntries(
      ['planned', 'posts', 'views', 'reached', 'strangers', 'profile', 'followers', 'sends'].map(
        (name) => [name, 777_777]
      )
    ) as unknown as ReachNetworkDay
    const reach: ReachView = {
      days: [{ day: '2027-01-17', instagram: day, threads: day }],
      threads: { planned: 5, limit: 5 },
      topicRefused: null,
      reached: { toon_tarot: 777_777 },
    }
    const report = madeUpReport(now)
    const state = madeUpState()
    const orders = possibleOrders(report, state, now, true)
    const given = { state, allowed: [], orders, yearOnSale: true, reason: 'weekly', now } as const
    const facts = salesFacts({ ...given, report })
    expect(salesFacts({ ...given, report: { ...report, reach } as typeof report })).toBe(facts)
    expect(facts).not.toMatch(VANITY)
    expect(Object.keys(report).join(' ')).not.toMatch(/reach|follow|like|stranger/i)
  })
})

describe('the rest of the site', () => {
  const every = (folder: string): string[] =>
    readdirSync(path.join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
      const name = `${folder}/${entry.name}`
      if (entry.isDirectory()) return every(name)
      return /\.tsx?$/.test(entry.name) ? [name] : []
    })
  const SOURCES = every('src').map(
    (file) => [file, readFileSync(path.join(ROOT, file), 'utf8')] as const
  )

  it('never reads the key of the state itself', () => {
    const readers = SOURCES.filter(
      ([file, source]) =>
        !file.startsWith('src/lib/sales/') && /SALES_KEYS|sales:(?:state|stop)/.test(source)
    )
    expect(readers.map(([file]) => file)).toEqual([])
  })

  it('the code of the posts takes only the levers, the permission and the note', () => {
    const LEVERS = ['postGoal', 'postExample', 'aiMayAct', 'noteFixedChange', 'fixedChange']
    const posts = SOURCES.filter(([file]) =>
      /^src\/(?:lib\/social|app\/go|app\/api\/cron\/social-|app\/api\/admin\/social)/.test(file)
    )
    expect(posts.length).toBeGreaterThan(50)
    for (const [file, source] of posts)
      for (const { from, names } of importsOf(source)) {
        if (!from.startsWith('@/lib/sales/') || from === '@/lib/sales/types') continue
        expect(from, file).toBe('@/lib/sales/store')
        expect(
          names.filter((name) => !LEVERS.includes(name)),
          file
        ).toEqual([])
      }
  })
})

describe('what visitors can get of it', () => {
  it('the public route takes the cards and nothing else out of the store', () => {
    const source = readFileSync(path.join(ROOT, 'src/app/api/next-card/route.ts'), 'utf8')
    const taken = importsOf(source).filter(({ from }) =>
      /^@\/lib\/sales\/(?!types|cards|levers)/.test(from)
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
