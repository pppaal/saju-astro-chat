/**
 * 시계 이름표 — 'America/New_York' → 'Eastern time' · 'ET'. 순수 함수 · 가벼운 모듈(엔진 표 없음)이라
 * 서버(엔진 달력 calendarModel)와 브라우저(/2027 첫 화면의 입춘 한 줄 newYearClock)가 같은 이름을 쓴다.
 * 표에 없는 존은 도시 이름 + Intl 의 짧은 존 이름(그 순간 기준 — 서머타임이면 서머타임 이름).
 */

export interface TzLabel {
  name: { ko: string; en: string }
  abbr: string
}

const TZ_NAMES: Record<string, TzLabel> = {
  'America/New_York': { name: { ko: '미국 동부 시간', en: 'Eastern time' }, abbr: 'ET' },
  'America/Detroit': { name: { ko: '미국 동부 시간', en: 'Eastern time' }, abbr: 'ET' },
  'America/Chicago': { name: { ko: '미국 중부 시간', en: 'Central time' }, abbr: 'CT' },
  'America/Denver': { name: { ko: '미국 산악 시간', en: 'Mountain time' }, abbr: 'MT' },
  'America/Phoenix': { name: { ko: '미국 산악 시간', en: 'Mountain time' }, abbr: 'MST' },
  'America/Los_Angeles': { name: { ko: '미국 태평양 시간', en: 'Pacific time' }, abbr: 'PT' },
  'America/Anchorage': { name: { ko: '알래스카 시간', en: 'Alaska time' }, abbr: 'AKT' },
  'Pacific/Honolulu': { name: { ko: '하와이 시간', en: 'Hawaii time' }, abbr: 'HT' },
  'Asia/Seoul': { name: { ko: '한국 시간', en: 'Korea time' }, abbr: 'KST' },
}

/** 존 이름표 — atUtc 는 Intl 의 짧은 이름을 고를 순간(서머타임 여부). */
export function tzLabelOf(tz: string, atUtc: string): TzLabel {
  const known = TZ_NAMES[tz]
  if (known) return known
  const city = tz.split('/').pop()?.replace(/_/g, ' ') ?? tz
  let abbr = tz
  try {
    abbr =
      new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' })
        .formatToParts(new Date(atUtc))
        .find((p) => p.type === 'timeZoneName')?.value ?? tz
  } catch {
    /* 알 수 없는 tz — IANA 이름 그대로 */
  }
  return { name: { ko: `${city} 시간`, en: `${city} time` }, abbr }
}
