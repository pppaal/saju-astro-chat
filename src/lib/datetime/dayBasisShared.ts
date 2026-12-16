/**
 * 달력의 하루 기준(date basis) — 서버와 브라우저가 함께 쓰는 이름표(가벼운 모듈: 표 · 서버 의존 없음).
 *
 *  - `dp_tz`    : 브라우저가 Intl 로 읽은 기기 타임존(IANA). 서버는 엄격히 검사한 뒤에만 쓴다
 *                 (dayBasis.ts strictIanaZone). 캐시 키에는 검사를 통과한 정식 이름만 들어간다.
 *  - `dp_basis` : 보는 사람이 고른 시계 — 'birth'(태어난 곳)일 때만 값이 있다. 그 밖(없음 · 다른 값)은
 *                 'here'(지금 있는 곳, 기본).
 *
 * 본명(출생 차트)은 언제나 태어난 곳이다 — 이 쿠키는 "하루를 어디 시계로 세나"만 바꾼다.
 */

export const VIEWER_TZ_COOKIE = 'dp_tz'
export const DAY_BASIS_COOKIE = 'dp_basis'
/** 쿠키 수명 — 1년(기기 존은 여행하면 바뀌고, 브라우저가 다시 맞춘다). */
export const DAY_BASIS_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/** 'here' = 지금 있는 곳(기본) · 'birth' = 태어난 곳. */
export type DayBasis = 'here' | 'birth'

/** 쿠키 값 → 기준. 정확히 'birth' 일 때만 태어난 곳, 나머지는 기본(지금 있는 곳). */
export function parseDayBasis(raw: unknown): DayBasis {
  return raw === 'birth' ? 'birth' : 'here'
}

/** document.cookie 에서 한 값 — 브라우저 전용(서버 · 테스트 환경에서는 null). */
export function readBrowserCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  for (const part of document.cookie.split(';')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim())
      } catch {
        return null
      }
    }
  }
  return null
}

/** 쿠키 한 값 쓰기 — 사이트 전체, 1년, Lax. 쓴 뒤 실제로 남았는지 돌려준다(쿠키가 막힌 브라우저). */
export function writeBrowserCookie(name: string, value: string): boolean {
  if (typeof document === 'undefined') return false
  const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${DAY_BASIS_COOKIE_MAX_AGE}; SameSite=Lax${secure}`
  return readBrowserCookie(name) === value
}

/** 기기 타임존(Intl) — 모르면 null. */
export function deviceTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return typeof tz === 'string' && tz ? tz : null
  } catch {
    return null
  }
}
