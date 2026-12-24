/**
 * Every table that can hold a member number must have an answer to "what happens when the member
 * leaves": the database removes the row, lib/user/deleteAccount removes it, or it stays on purpose.
 * A new table without an answer fails here.
 */
import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const schema = readFileSync('prisma/schema.prisma', 'utf8')
const source = readFileSync('src/lib/user/deleteAccount.ts', 'utf8')
const sql = globSync('prisma/migrations/*/migration.sql')
  .sort()
  .map((file) => readFileSync(file, 'utf8'))
  .join(' ')
  .replace(/\s+/g, ' ')

/** Columns that carry a member number (or a key built from one). */
const NUMBER_COLUMN = /^\s+(\w*[uU]serId|ownerId|memberId|referrerId|targetId|scopedKey)\s+String/gm

/** Removed by deleteAccount itself. */
const REMOVED_HERE = ['SharedResult', 'RequestIdempotencyLog', 'PageView', 'FunnelEvent']

/** Stays, with the reason. */
const KEPT: Record<string, string> = {
  'BonusCreditPurchase.userId':
    'bought packs, for the books (rows that were not bought are removed)',
  'AdminAuditLog.targetId': 'what an admin did stays on record, without the e-mail',
  'AdminAuditLog.adminUserId': 'the admin, not the member',
  'ReferralReward.referredUserId': 'belongs to the friend who invited',
  'TarotReading.sharedWithUserId': 'column without use',
  'TarotReading.paidByUserId': 'column without use',
  'User.referrerId': 'the database empties it (SetNull)',
}

const models = [...schema.matchAll(/^model (\w+) \{\n([\s\S]*?)^\}/gm)].map(([, name, body]) => ({
  name,
  body,
  columns: [...body.matchAll(NUMBER_COLUMN)].map((m) => m[1]),
}))

const cascades = (body: string, column: string) =>
  new RegExp(`@relation\\([^)]*fields: \\[${column}\\][^)]*onDelete: Cascade`).test(body)

describe('every table with a member number', () => {
  it('is found at all', () => {
    expect(models.filter((m) => m.columns.length > 0).length).toBeGreaterThan(15)
  })

  it('goes with the account, or stays for a written reason', () => {
    const open = models.flatMap(({ name, body, columns }) =>
      columns
        .filter(
          (column) =>
            !cascades(body, column) &&
            !REMOVED_HERE.includes(name) &&
            !(`${name}.${column}` in KEPT)
        )
        .map((column) => `${name}.${column}`)
    )
    expect(open).toEqual([])
  })

  it('the tables removed by hand are really named in the code', () => {
    for (const name of [...REMOVED_HERE, 'BonusCreditPurchase']) {
      const model = name[0].toLowerCase() + name.slice(1)
      expect(source).toMatch(new RegExp(`tx\\.${model}\\b|VISIT_TABLES = \\[[^\\]]*'${model}'`))
    }
  })

  it('a table that leans on the database really has the relation in the migrations', () => {
    const without = models
      .filter(({ body, columns }) => columns.includes('userId') && cascades(body, 'userId'))
      .map(({ name }) => name)
      .filter((name) => {
        const own = new RegExp(
          `(ALTER TABLE "${name}" ADD CONSTRAINT|CREATE TABLE (IF NOT EXISTS )?"${name}")[^;]*` +
            `FOREIGN KEY \\("userId"\\) REFERENCES "User" ?\\("id"\\) ON DELETE CASCADE`
        )
        return !own.test(sql)
      })
    // Removed in the same transaction as the member row instead.
    const byHand = without.filter((name) =>
      source.includes(`tx.${name[0].toLowerCase()}${name.slice(1)}.deleteMany`)
    )
    expect(without).toEqual(byHand)
  })

  it('the last look covers every table of the member', () => {
    const own = models
      .filter(({ body, columns }) => columns.includes('userId') && cascades(body, 'userId'))
      .map(({ name }) => name[0].toLowerCase() + name.slice(1))
    const list = /OWN_TABLES = \[([\s\S]*?)\]/.exec(source)?.[1] ?? ''
    expect([...list.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort()).toEqual(own.sort())
  })

  it('the list of what stays has no stale entry', () => {
    const all = models.flatMap((m) => m.columns.map((c) => `${m.name}.${c}`))
    expect(Object.keys(KEPT).filter((k) => !all.includes(k))).toEqual([])
  })
})
