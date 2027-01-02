/**
 * 돈을 지켜보는 코드는 읽기만 한다: Stripe 에서는 목록과 조회만, 표에는 아무것도 쓰지 않는다.
 * 쓰는 줄이 하나라도 들어오면 여기서 빨간불이 켜진다.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const DIR = path.join(process.cwd(), 'src/lib/money')
const files = readdirSync(DIR, { recursive: true, encoding: 'utf8' }).filter((f) =>
  /\.tsx?$/.test(f)
)
const codeOf = (file: string) => readFileSync(path.join(DIR, file), 'utf8')

const WRITES =
  /\.(create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany|cancel|confirm|capture|expire|close|pay|submit|finalizeInvoice|voidInvoice|del|\$transaction|\$executeRaw|\$executeRawUnsafe)\s*[(`]/
/** 돈이나 크레딧을 움직이는 모듈. */
const MOVES_MONEY = /from '@\/lib\/(credits|payments|api\/idempotency|stripe\/(?!client'))[^']*'/

describe('src/lib/money only reads', () => {
  it('has the files this guard is about', () => {
    expect(files).toEqual(expect.arrayContaining(['look.ts', 'paidList.ts', 'kinds.ts']))
  })

  it.each(files)('%s writes nothing and moves no money', (file) => {
    const code = codeOf(file)
    expect(code).not.toMatch(WRITES)
    expect(code).not.toMatch(MOVES_MONEY)
  })

  it.each(files)('%s asks Stripe only for lists and single things', (file) => {
    const calls = [...codeOf(file).matchAll(/\bstripe((?:\.\w+)+)\s*\(/g)].map(([, call]) => call)
    for (const call of calls) expect(call).toMatch(/\.(list|retrieve)$/)
  })

  it('would notice', () => {
    expect('stripe.refunds.create({})').toMatch(WRITES)
    expect('await prisma.userCredits.update({})').toMatch(WRITES)
    expect('prisma.$transaction([])').toMatch(WRITES)
    expect("import { addBonusCredits } from '@/lib/credits/creditService'").toMatch(MOVES_MONEY)
  })
})
