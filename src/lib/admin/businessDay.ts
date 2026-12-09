/**
 * 어드민 집계 공용 "영업일" 기준 — 한국시간(Asia/Seoul, UTC+9, DST 없음).
 *
 * Vercel 서버는 UTC 로 돌기 때문에 `new Date().setHours(0,0,0,0)` 이나
 * `toISOString().slice(0, 10)` 로 "오늘"·일별 버킷을 만들면 UTC 자정(=KST 09:00)
 * 기준이 된다. 운영자는 KST 로 읽으므로 KST 00:00~09:00 사이의 가입·결제가
 * "어제"로 빠지고, 페이지마다 다른 "오늘"이 생겼다(개요·매출·결제·유저 목록은
 * UTC, 방문자 페이지는 KST). 어드민의 모든 "오늘"·"최근 N일"·일별 버킷은 이
 * 모듈을 거쳐 같은 경계를 쓴다.
 *
 * 모든 함수는 `now` 를 주입받는다(테스트에서 시각 고정).
 */

export const BUSINESS_TIME_ZONE = 'Asia/Seoul'
/** 화면에 붙이는 기준 표기. */
export const BUSINESS_TZ_LABEL = '한국시간'

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000
export const DAY_MS = 24 * 60 * 60 * 1000

/** 주어진 시각이 속한 KST 날짜의 00:00(KST) 을 UTC Date 로. */
export function kstStartOfDay(now: Date = new Date()): Date {
  return new Date(Math.floor((now.getTime() + KST_OFFSET_MS) / DAY_MS) * DAY_MS - KST_OFFSET_MS)
}

/** 시각 → KST 날짜 키 'YYYY-MM-DD'. */
export function kstDayKey(d: Date): string {
  return new Date(d.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10)
}

/**
 * "최근 N일" 윈도 시작 — 오늘(KST)을 포함한 N개의 KST 달력일. 즉 N−1일 전
 * KST 자정. 롤링 N×24h 와 달리 일별 버킷 N개와 정확히 맞물려, 차트·CSV 합계가
 * 상단 합계와 일치한다.
 */
export function kstWindowStart(days: number, now: Date = new Date()): Date {
  const n = Math.max(1, Math.floor(days))
  return new Date(kstStartOfDay(now).getTime() - (n - 1) * DAY_MS)
}

/** kstWindowStart(days, now) 부터 오늘까지의 KST 날짜 키 N개(오래된 순). */
export function kstDayKeys(days: number, now: Date = new Date()): string[] {
  const start = kstWindowStart(days, now).getTime()
  const n = Math.max(1, Math.floor(days))
  return Array.from({ length: n }, (_, i) => kstDayKey(new Date(start + i * DAY_MS)))
}
