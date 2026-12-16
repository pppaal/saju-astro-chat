/**
 * 신년 리포트 입력 잠금(부분 unique 인덱스) — 이중 차감을 막는 DB 잠금이라 마이그레이션 · 런타임
 * self-heal · schema-verify 가 같은 DDL 을 써야 하고, schema-verify 는 테이블이 이미 있어도
 * (prisma db push 로 만든 DB 처럼 인덱스만 빠진 경우) 인덱스를 보장해야 한다.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const read = (p: string) => readFileSync(path.join(process.cwd(), p), 'utf8')
const norm = (sql: string) => sql.replace(/\s+/g, ' ').replace(/\( /g, '(').trim()
const WHERE = `WHERE "status" IN ('pending', 'generating', 'completed')`
const ON = `ON "YearReport"("userId", "year", "inputHash")`

describe('YearReport_active_input_key parity', () => {
  it('migration, runtime self-heal and schema-verify create the same partial unique index', () => {
    const migration = norm(read('prisma/migrations/20261210120000_year_report/migration.sql'))
    const store = norm(read('src/lib/destiny/yearReport/store.ts'))
    const verify = norm(read('scripts/prisma-schema-verify.js'))
    for (const src of [migration, store, verify]) {
      expect(src).toContain('UNIQUE INDEX')
      expect(src).toContain('"YearReport_active_input_key"')
      expect(src).toContain(ON)
      expect(src).toContain(WHERE)
    }
  })

  it('schema-verify ensures the index even when the table already exists', () => {
    const verify = read('scripts/prisma-schema-verify.js')
    const block = verify.slice(verify.indexOf('const REQUIRED_INDEXES'))
    expect(block).toContain("index: 'YearReport_active_input_key'")
    expect(norm(block)).toContain(
      `CREATE UNIQUE INDEX IF NOT EXISTS "YearReport_active_input_key" ${ON} ${WHERE}`
    )
    // main() 이 REQUIRED_INDEXES 를 돈다 — 빠진 테이블 분기 안이 아니라 따로.
    const main = verify.slice(verify.indexOf('async function main()'))
    expect(main).toContain('for (const entry of REQUIRED_INDEXES)')
    expect(main).toContain('await client.query(entry.sql)')
  })
})
