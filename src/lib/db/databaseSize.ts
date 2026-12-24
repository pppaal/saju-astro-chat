/**
 * 데이터베이스가 얼마나 찼나 — 밤 정리(reset-credits)가 결과와 로그에 적는다.
 *
 * 전체 크기(서버의 모든 데이터베이스의 합 — 이 하나만 재면 용량 한도에서 보는 것보다 작게 나온다)와
 * 가장 큰 표 다섯(인덱스 · TOAST 포함). 알림을 만들 때는 이 함수를 부르거나 그 밤의 결과를 읽으면
 * 된다. 읽기만 하고, 3초 안에 못 읽으면 null 이다(던지지 않는다).
 */
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'

export interface DatabaseSize {
  totalMb: number
  largestTables: { table: string; mb: number }[]
}

const toMb = (bytes: number) => Math.round((bytes / 1024 / 1024) * 10) / 10

export async function readDatabaseSize(): Promise<DatabaseSize | null> {
  try {
    // 첫 줄(table 이 null)이 전체, 나머지가 큰 표. float8 — bigint 는 JSON 으로 못 나간다.
    const [, rows] = await prisma.$transaction([
      prisma.$executeRaw`SET LOCAL statement_timeout = '3s'`,
      prisma.$queryRaw<Array<{ table: string | null; bytes: number }>>`
        SELECT NULL AS "table", SUM(pg_database_size(oid))::float8 AS "bytes"
          FROM pg_database WHERE has_database_privilege(oid, 'CONNECT')
        UNION ALL
        (SELECT CASE WHEN n.nspname = 'public' THEN c.relname::text
                     ELSE n.nspname || '.' || c.relname END,
                pg_total_relation_size(c.oid)::float8
           FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE c.relkind IN ('r', 'm') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
          ORDER BY 2 DESC NULLS LAST
          LIMIT 5)`,
    ])
    const total = rows.find((row) => row.table === null)
    if (!total) throw new Error('empty answer')
    return {
      totalMb: toMb(total.bytes),
      largestTables: rows.flatMap(({ table, bytes }) =>
        table === null ? [] : [{ table, mb: toMb(bytes) }]
      ),
    }
  } catch (err) {
    logger.error('[databaseSize] could not be read', {
      err: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}
