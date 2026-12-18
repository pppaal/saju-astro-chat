/**
 * 사주 새해(입춘)의 절대 순간 — 엔진의 세운 창(calendar-engine periodPillars.yearWindows, KASI 절입표)에서.
 * 출생 정보 없이 누구에게나 같은 순간이다(존은 보는 사람의 시계로 읽을 때만 쓴다 — newYearClock.ts).
 * /2027 첫 화면(출생 입력 전)의 "Korean new year starts … your time" 한 줄이 쓴다. 미리보기 · 리포트의
 * 입춘(facts.year.start)과 같은 창 · 같은 순간이다(테스트가 묶는다). 서버 전용(절입표를 브라우저로 보내지
 * 않는다). 순수 함수 — 시계를 읽지 않는다.
 */

import { yearWindows } from '@/lib/calendar-engine/periodPillars'

/** 그 사주년을 여는 입춘 순간(UTC ISO, 초까지 · 밀리초 없음 — facts.instantIn 과 같은 꼴). 없으면 null. */
export function ipchunUtcOf(sajuYear: number): string | null {
  const ws = yearWindows({ start: `${sajuYear}-01-01`, end: `${sajuYear}-12-31` }, 'Asia/Seoul')
  const w = ws.find((x) => x.sajuYear === sajuYear)
  const ms = w ? Date.parse(w.opensAt) : NaN
  if (!Number.isFinite(ms)) return null
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')
}
