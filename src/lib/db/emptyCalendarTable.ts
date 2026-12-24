/**
 * 달력 저장소(CalendarBuildCache)를 통째로 비운다 — 지금 코드가 읽지 못하는 행(압축 전의 큰 평문 행,
 * 옛 엔진 버전의 행)이 표를 채우고 있을 때.
 *
 * 왜 지우기로는 안 되나: 행을 지워도 Postgres 의 표 파일은 작아지지 않는다. 지운 자리 뒤에 새 행이
 * 하나라도 있으면 VACUUM 도 파일을 자르지 못한다. 작은 Postgres 16 에 진짜 행 400개를 넣고 잰 값
 * (배포와 밤 정리 사이에 새 행 50개): 219 MB → 지운 뒤 219 MB → VACUUM 뒤 219 MB → 비운 뒤 32 kB.
 *
 * 이 표는 언제든 다시 계산할 수 있는 결과만 담는다. 비우는 순간의 방문자는 행을 못 찾고 그 달을 다시
 * 계산할 뿐이다(persistence 는 읽기 · 쓰기 실패를 모두 삼킨다).
 *
 * 안전장치
 *  - 이 표 하나만. CASCADE 를 쓰지 않아, 누가 이 표를 참조하게 되면 실패하고 끝난다.
 *  - 옛 행(CALENDAR_ROW_PREFIX 로 시작하지 않는 행)이 있어야 돌고, 비우면 그 행이 사라진다. 그래서
 *    저장 형식이나 엔진 버전이 바뀔 때마다 많아야 한 번이고, 되풀이해도 해가 없다.
 *  - 큰 표일 때만, 그리고 그 절반 넘게가 옛 행이거나 빈 자리일 때만. 아니면 dataRetention 이 옛 행을
 *    지우는 것으로 충분하다.
 *  - 비우는 잠금은 2초까지만 기다린다 — 기다리는 동안 이 표를 읽는 방문자도 함께 기다리기 때문이다.
 *    못 잡으면 다음 밤에 다시 한다. (1초가 넘어야 돌고 있던 autovacuum 이 자리를 비킨다.)
 *  - 데이터베이스가 읽기 전용으로 바뀐 밤에도 비운다 — 이 한 트랜잭션만 쓰기로 연다. 자리를 되찾는
 *    일이라 그런 밤에 가장 필요하다.
 *  - 던지지 않는다. 실패는 로그에 남고 나머지 밤 정리는 이어진다.
 */
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { CALENDAR_ROW_PREFIX } from '@/lib/calendar-engine/blobCodec'

/** 이보다 작은 표는 비울 것 없이 옛 행만 지운다. */
const MIN_TABLE_BYTES = 20 * 1024 * 1024

// pg_column_size 는 큰 값을 풀지 않고 저장된 크기만 읽는다 — 표가 커도 빠르다.
const SIZE_SQL = `
  SELECT COUNT(*) FILTER (WHERE "monthKey" NOT LIKE '${CALENDAR_ROW_PREFIX}%')::int AS "oldRows",
         COALESCE(SUM(pg_column_size("data")) FILTER (WHERE "monthKey" LIKE '${CALENDAR_ROW_PREFIX}%'), 0)::float8
           AS "packedBytes",
         pg_total_relation_size('"CalendarBuildCache"')::float8 AS "tableBytes"
  FROM "CalendarBuildCache"`

export async function emptyCalendarTable(): Promise<'not needed' | 'emptied' | 'failed'> {
  try {
    const [size] =
      await prisma.$queryRawUnsafe<
        Array<{ oldRows: number; packedBytes: number; tableBytes: number }>
      >(SIZE_SQL)
    if (
      !size?.oldRows ||
      size.tableBytes < MIN_TABLE_BYTES ||
      size.packedBytes * 2 > size.tableBytes
    ) {
      return 'not needed'
    }
    await prisma.$transaction([
      // 첫 문장이어야 한다 — 질의가 하나라도 앞서면 Postgres 가 받지 않는다.
      prisma.$executeRawUnsafe(`SET TRANSACTION READ WRITE`),
      prisma.$executeRawUnsafe(`SET LOCAL lock_timeout = '2s'`),
      // Prisma 는 묶음 트랜잭션을 5초에 끊는다 — 그 전에 Postgres 가 스스로 그만두고 깨끗이 되돌린다.
      prisma.$executeRawUnsafe(`SET LOCAL statement_timeout = '4s'`),
      prisma.$executeRawUnsafe(`TRUNCATE TABLE "CalendarBuildCache"`),
    ])
    logger.warn(
      '[dataRetention] calendar table emptied (rows that the code cannot read any more)',
      size
    )
    return 'emptied'
  } catch (err) {
    logger.error('[dataRetention] calendar table not emptied — next night again', {
      err: err instanceof Error ? err.message : String(err),
    })
    return 'failed'
  }
}
