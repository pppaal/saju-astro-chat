// 데일리 타로 연속 뽑기(스트릭) — 재방문 습관 루프. localStorage 만 사용해
// 게스트도 동작하고 DB 를 건드리지 않는다. '오늘'은 호출부가 서버가 준
// reading.date(보는 사람 시계의 날짜)를 그대로 넘겨, 클라·서버 날짜 기준을 일치시킨다
// (클라에서 자정 롤오버를 다시 계산하다 어긋나는 문제 방지).

export const STREAK_KEY = 'dp_tarot_streak'

interface StoredStreak {
  lastDate?: string
  count?: number
  /** 마지막으로 본 때의 시계(Date#getTimezoneOffset, 분). 예전 기록엔 없다. */
  offset?: number
}

/** UTC 고정 계산 — 입력이 이미 YYYY-MM-DD 날짜 문자열이라 안전. */
function shiftDay(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** YYYY-MM-DD 하루 전. */
export function prevDay(dateStr: string): string {
  return shiftDay(dateStr, -1)
}

/** 마지막으로 본 곳의 시계로 센 지금 날짜. */
function dateAtOffset(offset: number, now: Date): string {
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

/**
 * 오늘 카드를 처음 본 날에만 카운트를 갱신하고 현재 연속일을 돌려준다. 어제 봤으면 +1,
 * 하루라도 건너뛰었으면 1 로 리셋. 같은 날 재호출은 그대로(멱등). localStorage 가 막히면 0.
 *
 * 날짜선을 넘어도 끊지 않는다:
 *  - 날짜가 하루 뒤로 갔으면(한국 날짜로 적힌 예전 기록 · 서쪽으로 간 여행) 같은 날로 본다.
 *  - 이틀 앞으로 갔어도 지난번 있던 곳에선 바로 다음 날이면(미국 → 한국) 이어진 것으로 본다.
 */
export function bumpStreakForToday(today: string, now: Date = new Date()): number {
  try {
    const raw = localStorage.getItem(STREAK_KEY)
    const data = raw ? (JSON.parse(raw) as StoredStreak) : {}
    const last = data.lastDate
    let count = data.count || 0
    if (last !== today) {
      const nextDayHere = last === prevDay(today)
      const nextDayThere =
        typeof data.offset === 'number' && last === prevDay(dateAtOffset(data.offset, now))
      const wentBackADay = last === shiftDay(today, 1)
      if (nextDayHere || nextDayThere) count += 1
      else if (!wentBackADay) count = 1
      localStorage.setItem(
        STREAK_KEY,
        JSON.stringify({ lastDate: today, count, offset: now.getTimezoneOffset() })
      )
    }
    return count
  } catch {
    return 0
  }
}
