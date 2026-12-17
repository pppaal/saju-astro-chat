/**
 * 출생 도시 자동완성의 표시 문자열 도우미(사이트 점검 FX-05).
 *
 * - 목록 한 줄: 도시 이름은 굵게, 주 · 나라는 옅게 — 'Los Angeles' / 'California, United States'.
 * - 고른 뒤 한 줄: 'Los Angeles, California, United States · Pacific Time' — 같은 이름의 다른
 *   나라 도시를 골랐으면 여기서 바로 보인다(틀린 도시는 출생 시간대를 조용히 바꾼다).
 */

/** API 표시 문자열('Los Angeles, California, United States')을 이름 / 나머지로 나눈다. */
export function splitCityDisplay(
  display: string,
  name: string
): { primary: string; secondary: string } {
  const head = `${name}, `
  if (name && display.startsWith(head)) {
    return { primary: name, secondary: display.slice(head.length) }
  }
  return { primary: display, secondary: '' }
}

/**
 * IANA 존 → 사람이 읽는 이름('America/Los_Angeles' → 'Pacific Time', 한국어 '미 태평양 시간').
 * 브라우저가 longGeneric 을 모르면 'Los Angeles time' 처럼 존 끝 이름으로.
 */
export function timeZoneLabel(
  timeZone: string,
  locale: 'ko' | 'en',
  at: Date = new Date()
): string {
  try {
    const part = new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
      timeZone,
      timeZoneName: 'longGeneric',
    })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName')?.value
    if (part && !/^GMT[+-]/.test(part)) return part
  } catch {
    // 모르는 존 — 아래 폴백
  }
  const city = (timeZone.split('/').pop() ?? timeZone).replace(/_/g, ' ')
  return locale === 'ko' ? `${city} 시간` : `${city} time`
}
