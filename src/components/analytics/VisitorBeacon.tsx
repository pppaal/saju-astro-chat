'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { isAdminPath } from './isAdminPath'
import { readUtmParams } from '@/lib/analytics/utm'
import { resultViewKey, resultViewPath } from '@/lib/analytics/resultView'
import { countedPath } from '@/lib/analytics/countedPath'

/**
 * 익명 방문 비콘 — 페이지 전환마다 /api/track/visit 로 pathname 을 보낸다.
 * 서버가 일별 회전 해시로 익명 집계(쿠키·PII 없음)하므로 동의와 무관하게
 * 동작한다. best-effort: 실패해도 무시.
 *
 * 주소에 링크 꼬리표(utm_source/medium/campaign)가 있으면 그 원시 값도 함께 보낸다
 * (서버가 허용 문자·64자로 정제). 다른 쿼리 값은 보내지 않는다.
 *
 * 출생 쿼리 결과 화면(/calendar?date=… · /2027?date=…)은 같은 pathname 이라도 결과 한 번을 따로
 * 센다 — 고정 가상 경로('/calendar/result' · '/2027/result', analytics/resultView)만 보내고 쿼리 값은
 * 보내지 않는다(성장 계획 #3). 폼에서 보내면 쿼리만 바뀌므로 쿼리 변화도 지켜본다. /2027 은 기기 tz
 * (?vtz)가 붙은 미리보기 화면만 결과로 센다(resultViewPath).
 *
 * GA/Clarity 와 달리 1st-party 라 어드민 '방문자' 탭에서 직접 본다.
 */
function send(path: string): void {
  const referrer = typeof document !== 'undefined' ? document.referrer : ''
  const utm = typeof window !== 'undefined' ? readUtmParams(window.location.search) : {}
  try {
    void fetch('/api/track/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, referrer, ...utm }),
      keepalive: true,
      cache: 'no-store',
    }).catch(() => {})
  } catch {
    /* noop — tracking is non-critical */
  }
}

export function VisitorBeacon() {
  const pathname = countedPath(usePathname())
  const searchKey = useSearchParams()?.toString() ?? ''
  const lastSent = useRef<string | null>(null)
  const lastResult = useRef<string | null>(null)

  useEffect(() => {
    if (!pathname) return
    // /admin 은 내부 도구라 집계 제외(서버에서도 막지만 호출 자체를 아낀다).
    if (isAdminPath(pathname)) return
    // 같은 경로 중복 전송 방지(리렌더 가드).
    if (lastSent.current !== pathname) {
      lastSent.current = pathname
      send(pathname)
    }
    // 결과 화면 — 같은 결과(경로 + 출생 필드)에선 한 번. /2027 의 vtz 다리('Loading…' → vtz 붙여
    // 다시 열기)는 결과가 아니고, vtz · lang · 이름 · 도시만 바뀐 주소도 같은 결과다. 비교 키는 이 탭
    // 메모리에만 남는다(보내지 않는다).
    const result = resultViewPath(pathname, searchKey)
    const resultKey = result ? resultViewKey(pathname, searchKey) : null
    if (result && resultKey !== lastResult.current) send(result)
    lastResult.current = resultKey
  }, [pathname, searchKey])

  return null
}
