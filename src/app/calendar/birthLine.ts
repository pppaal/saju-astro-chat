/* ============================================================
   캘린더 상단 줄 출생 표기 (순수 함수 — 서버 의존 없음)
   KO '1995.2.9 06:40', EN 'Feb 9, 1995 · 6:40 AM'(감사 ui-run-13: EN 화면에 한국식
   '1990.7.4 15:20'). loadTierData·예시 화면(preview/sample.ts)이 같은 함수를 쓴다.
   ============================================================ */

const MONTH_ABBR_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

/** EN 12시간제 'h:mm AM' — 'HH:mm' 이 아니면 null. */
export function formatTime12En(birthTime: string): string | null {
  const hm = birthTime.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!hm) return null
  const h = Number(hm[1])
  return `${h % 12 === 0 ? 12 : h % 12}:${hm[2]} ${h < 12 ? 'AM' : 'PM'}`
}

/** EN 미국식 날짜 'Feb 9, 1995'. */
export function formatDateEn(birthDate: string): string {
  const [y, m, d] = birthDate.split('-')
  return `${MONTH_ABBR_EN[Number(m) - 1] ?? m} ${Number(d)}, ${Number(y)}`
}

// 시간 미상이면 날짜만(정오 앵커 '12:00' 을 실제 출생 시각처럼 보여주지 않는다).
export function formatBirthLine(
  birthDate: string,
  birthTime: string,
  timeUnknown = false,
  lang: 'ko' | 'en' = 'ko'
): string {
  if (lang === 'en') {
    const date = formatDateEn(birthDate)
    if (timeUnknown) return date
    const time = formatTime12En(birthTime)
    return `${date} · ${time ?? birthTime}`
  }
  const [y, m, d] = birthDate.split('-')
  const ymd = `${Number(y)}.${Number(m)}.${Number(d)}`
  return timeUnknown ? ymd : `${ymd} ${birthTime}`
}
