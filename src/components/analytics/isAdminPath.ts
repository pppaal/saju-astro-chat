/**
 * 어드민(내부 도구) 경로인지 — /admin, /admin/*, /ko/admin/*.
 * 외부 분석(GA)·세션 리플레이(Clarity)·방문 비콘을 어드민에서 끄는 데 쓴다.
 */
export function isAdminPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return /^(\/ko)?\/admin(\/|$)/.test(pathname)
}
