// src/lib/social/dayKey.ts
//
// 소셜 "하루"의 기준 — 미국 동부(America/New_York) 달력일. 소셜은 영어·미국
// 우선이라 콘텐츠 날짜·발행 슬롯·답글 창·학습 창이 전부 ET 하루로 묶인다.
// DST 는 Intl 이 처리한다(EST UTC-5 / EDT UTC-4).
//
// 순수 함수, 서버/클라이언트 공용 — import 없음(어드민 페이지가 기본 날짜로 쓴다).

export const SOCIAL_DAY_TIMEZONE = 'America/New_York'

let formatter: Intl.DateTimeFormat | null = null

function dayFormatter(): Intl.DateTimeFormat {
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: SOCIAL_DAY_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
  }
  return formatter
}

/** 'YYYY-MM-DD' of `now` in America/New_York (DST-aware via Intl, en-CA format). */
export function socialDayKey(now: Date = new Date()): string {
  // formatToParts 로 조립 — 로케일 구분자 차이에 흔들리지 않게.
  const parts = dayFormatter().formatToParts(now)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/**
 * Ordinal of a UTC hour within the ET social day: (utcHour + 24 - 4) % 24.
 * 04 UTC = 0 (EDT 자정). EST 에선 04 UTC 가 전날 23시지만 04·05 UTC 는 발행
 * 슬롯이 아니므로 시간 단위 비교에 영향이 없다.
 */
export function socialDayHourOrdinal(utcHour: number): number {
  const h = Math.floor(utcHour)
  return (((h - 4) % 24) + 24) % 24
}

let clockFormatter: Intl.DateTimeFormat | null = null

/**
 * Minutes since ET midnight of `now`'s social day (0..1439) and the day's UTC offset in hours (4 EDT /
 * 5 EST). socialDayHourOrdinal assumes EDT; in EST 04 UTC is 23:xx of the ET day that is ending, not the
 * start of the next one, so "is a run still ahead today" needs the real ET clock.
 */
export function socialDayClock(now: Date = new Date()): { minute: number; utcOffsetHours: number } {
  if (!clockFormatter) {
    clockFormatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: SOCIAL_DAY_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
  }
  const parts = clockFormatter.formatToParts(now)
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  const utcOffsetHours = (((now.getUTCHours() - hour) % 24) + 24) % 24
  return { minute: hour * 60 + minute, utcOffsetHours }
}

/** Previous N day keys incl. today, newest first (for replies/learn windows). */
export function recentSocialDayKeys(n: number, now: Date = new Date()): string[] {
  const count = Math.max(0, Math.floor(n))
  if (count === 0) return []
  const today = socialDayKey(now)
  const [y, m, d] = today.split('-').map(Number)
  // 달력 산술은 UTC 정오 기준 — DST 와 무관하게 하루씩 뒤로.
  const base = Date.UTC(y, m - 1, d, 12)
  const keys: string[] = []
  for (let i = 0; i < count; i++) {
    keys.push(new Date(base - i * 86_400_000).toISOString().slice(0, 10))
  }
  return keys
}
