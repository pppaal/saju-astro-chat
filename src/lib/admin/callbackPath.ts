/**
 * 로그인 후 돌아갈 어드민 경로 검증.
 *
 * 어드민 레이아웃은 로그인 안 된 요청을 로그인 페이지로 보내면서 원래 요청한
 * 경로(proxy 가 x-pathname 헤더로 넘김)를 callbackUrl 로 붙인다. 헤더 값은
 * 신뢰하지 않고 '/admin' 아래의 평범한 경로(+ 쿼리)만 통과시키며, 나머지는
 * 전부 '/admin' 으로 떨어뜨린다 — 외부 주소나 '//host' 로의 오픈 리다이렉트 방지.
 */

export const ADMIN_HOME = '/admin'

// /admin 또는 /admin/하위경로 (경로 조각은 영문·숫자·-_. 만)
const ADMIN_PATH_RE = /^\/admin(?:\/[A-Za-z0-9._-]+)*\/?$/
// 쿼리는 퍼센트 인코딩된 평범한 문자만
const SEARCH_RE = /^\?[A-Za-z0-9._~%=&+-]*$/
const MAX_LEN = 300

export function adminCallbackPath(raw: string | null | undefined): string {
  if (!raw || raw.length > MAX_LEN) return ADMIN_HOME
  const q = raw.indexOf('?')
  const path = q === -1 ? raw : raw.slice(0, q)
  const search = q === -1 ? '' : raw.slice(q)
  if (!ADMIN_PATH_RE.test(path)) return ADMIN_HOME
  // '.'·'..' 조각은 브라우저가 상위 경로로 접어 어드민 밖으로 나갈 수 있다
  if (path.split('/').some((seg) => /^\.+$/.test(seg))) return ADMIN_HOME
  if (search && !SEARCH_RE.test(search)) return path
  return path + search
}
