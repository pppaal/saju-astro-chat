/* ============================================================
   결과 저장용 압축 래퍼 — brotli
   ───────────────────────────────────────────────────────────
   엔진 결과는 같은 말이 셀마다 반복돼 압축이 잘 먹는다. 실측(진짜 엔진, 합성 인물 5명 평균,
   Postgres 16 에 놓인 크기 — 평문 → 압축):
     · 월 셀            JSON 3.15 MB   999 KB → 111 KB   (압축 71 ms, 풀기 33 ms CPU)
     · 달력 한 달 화면  JSON 219 KB     98 KB →  23 KB   (압축 6.5 ms, 풀기 3.5 ms)
     · 본명             JSON 21 KB     8.3 KB → 6.6 KB   — 얻는 게 적어 본명 행은 평문 그대로 둔다.

   저장 모양: 기존 `Json` 컬럼(또는 Redis 값)에 그대로 들어가는 래퍼 `{ __c: 'br1', d: '<base64>' }`
   — 마이그레이션이 없다. 글자 그대로 담으므로 읽으면 객체 키 순서까지 처음과 같다(평문 jsonb 는
   키 순서를 바꾼다).

   압축한 값은 반드시 자기 키 이름을 쓴다(persistence 의 CALENDAR_ROW_PREFIX · 2027 미리보기의 v2).
   압축을 모르는 예전 코드가 같은 키에서 이 래퍼를 읽으면 평문으로 착각한다.
   ============================================================ */

import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib'
import type { Prisma } from '@/lib/db/prisma'

/** 저장 형식 이름 — 래퍼의 표시이자 저장 키의 앞부분. 형식을 바꾸면 새 이름을 쓴다. */
export const BLOB_FORM = 'br1' as const

// q5 — 크기와 속도의 균형점. 한 달 화면에서 q7 은 8 % 작아지는 대신 CPU 1.5 배, q11 은 19 % 작아지는
// 대신 CPU 100 배가 넘는다(실측).
const QUALITY = 5

interface PackedBlob {
  __c: typeof BLOB_FORM
  /** base64(brotli(utf8 JSON)) */
  d: string
}

function isPacked(v: unknown): v is PackedBlob {
  return (
    typeof v === 'object' &&
    v !== null &&
    !Array.isArray(v) &&
    (v as { __c?: unknown }).__c === BLOB_FORM &&
    typeof (v as { d?: unknown }).d === 'string'
  )
}

/** 값 → 압축 래퍼. 압축이 실패하면 값 그대로 — decodeBlob 은 평문도 통과시킨다. */
export function encodeBlob(value: unknown): Prisma.InputJsonValue {
  try {
    const json = Buffer.from(JSON.stringify(value), 'utf8')
    const packed = brotliCompressSync(json, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: QUALITY,
        [constants.BROTLI_PARAM_SIZE_HINT]: json.length,
      },
    })
    return { __c: BLOB_FORM, d: packed.toString('base64') }
  } catch {
    return value as Prisma.InputJsonValue
  }
}

/** 저장값 → 원본. 래퍼가 아니면 그대로. 깨진 래퍼는 던진다 — 호출부가 '없음'으로 보고 다시 계산한다. */
export function decodeBlob<T>(stored: unknown): T {
  if (!isPacked(stored)) return stored as T
  return JSON.parse(brotliDecompressSync(Buffer.from(stored.d, 'base64')).toString('utf8')) as T
}
