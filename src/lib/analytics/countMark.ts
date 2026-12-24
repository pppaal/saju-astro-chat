/**
 * "이 기기는 방문 수에서 빼기" 표시 — 사장님 기기와 우리 점검용 브라우저를 방문 수에서 뺀다.
 *
 * 1st-party 쿠키 `dp_no_count=1` 하나(path=/, SameSite=Lax, 400일). 값은 늘 '1' 이라 개인정보가
 * 없다. 어드민 방문자 화면의 버튼만 이 쿠키를 만든다 — 보통 방문자에게는 절대 생기지 않는다.
 *
 *  - 브라우저: 표시가 있으면 방문 비콘·단계 비콘이 아무것도 보내지 않는다(postCount.ts).
 *  - 서버: /api/track/* 가 표시가 실린 요청을 세지 않는다(countedVisitor.ts).
 *
 * import 가 없어 서버·브라우저 어디서나 쓴다. 쿠키를 막은 브라우저에서도 throw 하지 않는다.
 */

export const COUNT_MARK_COOKIE = 'dp_no_count'

/** 자동으로 조종되는 브라우저가 비콘에 붙이는 헤더(postCount.ts) — 서버가 세지 않는다. */
export const TEST_BROWSER_HEADER = 'x-dp-test-browser'

/** 브라우저가 받아 주는 가장 긴 기간(400일). 방문자 화면을 열어 다시 켜면 처음부터 다시 센다. */
export const COUNT_MARK_MAX_AGE_SECONDS = 400 * 24 * 60 * 60

const MARK_VALUE = '1'

/** 쿠키 헤더(또는 document.cookie) 문자열에 표시가 있는지. */
export function cookieStringHasCountMark(cookies: string | null | undefined): boolean {
  if (!cookies) return false
  return cookies.split(';').some((part) => {
    const eq = part.indexOf('=')
    if (eq < 0) return false
    return (
      part.slice(0, eq).trim() === COUNT_MARK_COOKIE && part.slice(eq + 1).trim() === MARK_VALUE
    )
  })
}

/** 서버 — 이 요청에 표시가 실려 왔는지. */
export function requestHasCountMark(req: { headers: Headers }): boolean {
  return cookieStringHasCountMark(req.headers.get('cookie'))
}

/** 브라우저 — 이 기기에 표시가 있는지. 서버에서 부르거나 쿠키를 읽을 수 없으면 false. */
export function isDeviceUncounted(): boolean {
  if (typeof document === 'undefined') return false
  try {
    return cookieStringHasCountMark(document.cookie)
  } catch {
    return false
  }
}

/**
 * 브라우저 — 표시를 켜거나(방문 수에서 빼기) 끈다(다시 세기).
 * 돌려주는 값: 지금 상태가 원한 대로면 true, 쿠키가 막혀 바뀌지 않았으면 false.
 */
export function setDeviceUncounted(on: boolean): boolean {
  if (typeof document === 'undefined') return false
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = on
      ? `${COUNT_MARK_COOKIE}=${MARK_VALUE}; Path=/; Max-Age=${COUNT_MARK_MAX_AGE_SECONDS}; SameSite=Lax${secure}`
      : `${COUNT_MARK_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
  } catch {
    return false
  }
  return isDeviceUncounted() === on
}
