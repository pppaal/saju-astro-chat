/**
 * 돈을 지켜보는 코드는 읽기만 한다. 금지 목록은 쓰는 법을 하나 빠뜨리면 뚫리므로 허용 목록이다:
 * 무엇을 가져오는지, Stripe 와 표에 무엇을 묻는지, Redis 의 어느 자리에 쓰는지가 여기 적힌 것뿐이어야
 * 한다. 새 줄이 필요하면 먼저 여기에 적고, 읽기인지 스스로 확인한다.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const DIR = path.join(process.cwd(), 'src/lib/money')
const files = readdirSync(DIR, { recursive: true, encoding: 'utf8' }).filter((f) =>
  /\.tsx?$/.test(f)
)

/** 이 모듈들은 읽거나(관리자 알림 한 줄 말고는) 계산만 한다. */
const IMPORTS = [
  'stripe',
  './kinds',
  './paidList',
  '@/lib/admin/adminAlert',
  '@/lib/admin/anomaly',
  '@/lib/admin/businessDay',
  '@/lib/admin/packRefunds',
  '@/lib/admin/paymentsConfigCheck',
  '@/lib/admin/realUser',
  '@/lib/admin/stripeEvents',
  '@/lib/cache/redis-cache',
  '@/lib/config/pricing',
  '@/lib/db/prisma',
  '@/lib/llm/costBook',
  '@/lib/logger',
  '@/lib/sales/count',
  '@/lib/sales/soon',
  '@/lib/stripe/client',
]
const STRIPE_READS = ['disputes.list', 'checkout.sessions.list']
const TABLE_READS = ['findMany', 'count']
/** 이 이름들만 Redis 에서 가져온다. 쓰는 것은 지난 점검 한 자리뿐이다. */
const STORE = ['cacheGetManyResult', 'cacheSet(MONEY_LOOK_KEY']

/** 읽기라고 확인하지 않은 줄들. 빈 목록이면 이 코드는 읽기만 한다. */
function unknownLines(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const all = (pattern: RegExp) => [...code.matchAll(pattern)]
  const out: string[] = []
  const check = (ok: boolean, text: string) => void (ok || out.push(text.trim()))

  for (const [line, from] of all(/\b(?:from|import)\s*(['"][^'"]*['"])/g)) {
    check(IMPORTS.includes(from.slice(1, -1)), line)
  }
  // 나중에 가져오기, 바깥으로 직접 묻기, 날 SQL.
  for (const [line] of all(/\b(?:import|require|fetch|rawRequest|eval)\s*\(.*|\$\w+.*/g)) {
    check(false, line)
  }
  // 이름을 바꿔 부르기: ['create'](), ?.(). 타입 Stripe['…'] 과 숫자 자리(?.[1])는 부르는 것이 아니다.
  for (const [line] of all(
    /(?<=[\w)\]])(?<!\bStripe(?:\['\w+'\])*)\[\s*['"`]\w+['"`]\s*\].*|\?\.\s*(?:\(|\[(?!\d+\])).*/g
  )) {
    check(false, line)
  }
  // 모든 stripe 와 prisma 는 정해 둔 질문으로 이어지거나, 다른 곳에 통째로 넘겨진다.
  for (const [line, chain] of all(/\bstripe((?:\s*[!?]?\.\s*\w+)+).*/g)) {
    check(STRIPE_READS.includes(chain.replace(/[\s!?]/g, '').slice(1)), line)
  }
  for (const [line, , ask] of all(/\bprisma\s*[!?]?\.\s*(\w+)((?:\s*[!?]?\.\s*\w+)*).*/g)) {
    check(TABLE_READS.includes(ask.replace(/[\s!?]/g, '').slice(1)), line)
  }
  for (const [line] of all(/=\s*(?:stripe|prisma)\b.*/g)) check(false, line)
  // Redis: 읽기 하나, 쓰기 한 자리.
  for (const [call] of all(/\bcache[A-Z]\w*(?:\(\w*)?/g)) {
    check(
      STORE.some((known) => known === call || known.startsWith(`${call}(`)) ||
        call.startsWith('cacheGetManyResult('),
      call
    )
  }
  return out
}

describe('src/lib/money only reads', () => {
  it('has the files this guard is about', () => {
    expect(files).toEqual(expect.arrayContaining(['look.ts', 'paidList.ts', 'kinds.ts']))
  })

  it.each(files)('%s contains only reads that are known', (file) => {
    expect(unknownLines(readFileSync(path.join(DIR, file), 'utf8'))).toEqual([])
  })

  it.each([
    "import { addBonusCredits } from '@/lib/credits/creditService'",
    'import { addBonusCredits } from "../credits/creditService"',
    "import '@/lib/api/idempotency'",
    "import { refundPack } from '@/lib/admin/refundPack'",
    "export { POST } from '@/app/api/admin/reconcile/route'",
    "const credits = await import('@/lib/credits/creditService')",
    "const credits = require('../credits/creditService')",
    'await stripe.refunds.create({ payment_intent: id })',
    'await stripe!.refunds\n      .create({ payment_intent: id })',
    "await stripe.refunds['create']({ payment_intent: id })",
    'await stripe.refunds.create?.({ payment_intent: id })',
    'const { create } = stripe.refunds',
    'const shop = stripe',
    'await stripe.invoices.sendInvoice(id)',
    'await stripe.subscriptions.resume(id)',
    "await stripe.rawRequest('POST', '/v1/refunds')",
    "await fetch('https://api.stripe.com/v1/refunds', { method: 'POST' })",
    'await prisma.userCredits.update({})',
    'await prisma.user.deleteMany({})',
    'await prisma.$transaction([])',
    'await prisma.$executeRaw<number>`UPDATE "UserCredits" SET "x" = 1`',
    'await prisma.$queryRaw`UPDATE "UserCredits" SET "x" = 1 RETURNING *`',
    'await prisma.$queryRawUnsafe(\'DELETE FROM "UserCredits"\')',
    'const db = prisma',
    "await cacheSet('sales:stop', true)",
    'await cacheDel(MONEY_LOOK_KEY)',
  ])('would notice: %s', (line) => {
    expect(unknownLines(`export async function f() {\n  ${line}\n}`)).not.toEqual([])
  })
})
