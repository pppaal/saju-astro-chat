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
    expect(main).toContain('await client.query(guardedIndexSql(entry.sql))')
  })

  it('schema-verify takes no table lock when the index is already there, and bounds the wait when it is not', () => {
    const verify = read('scripts/prisma-schema-verify.js')
    const main = verify.slice(verify.indexOf('async function main()'))
    // 있으면 DDL 을 보내지 않는다(IF NOT EXISTS 라도 CREATE INDEX 는 ShareLock 을 먼저 기다린다).
    const loop = main.slice(main.indexOf('for (const entry of REQUIRED_INDEXES)'))
    expect(loop.indexOf('indexExists(client, entry.index)')).toBeGreaterThan(-1)
    expect(loop.indexOf('indexExists(client, entry.index)')).toBeLessThan(
      loop.indexOf('guardedIndexSql(entry.sql)')
    )
    expect(verify).toMatch(/FROM pg_indexes[\s\S]*indexname = \$1/)
    // 없을 때는 한 쿼리 문자열 안의 한 트랜잭션 — pooler 가 SET 과 DDL 을 다른 백엔드로 보낼 수 없다.
    const guarded = verify.slice(verify.indexOf('function guardedIndexSql'))
    expect(guarded).toMatch(
      /`BEGIN; SET LOCAL lock_timeout = '\d+s'; SET LOCAL statement_timeout = '\d+s'; \$\{sql\}; COMMIT;`/
    )
    // 실패하면 그 트랜잭션을 닫고 경고만(빌드는 계속).
    expect(loop).toContain("await client.query('ROLLBACK').catch(() => {})")
    expect(loop).toContain('console.warn(')
  })
})
