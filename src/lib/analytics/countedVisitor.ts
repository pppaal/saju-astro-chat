/**
 * 이 비콘을 방문·단계 수에 넣을지 — /api/track/visit · event · funnel 이 같은 규칙을 쓴다.
 *
 * 빼는 것: 로봇과 테스트 브라우저, "이 기기는 빼기" 표시(countMark), 로그인한 관리자.
 * 보통 방문자와 회원은 그대로 센다. 관리자인지 확인하지 못했으면(DB 오류) 센다. 서버 전용.
 */

import { isAdminUser } from '@/lib/auth/admin'
import type { ApiContext } from '@/lib/api/middleware'
import { requestHasCountMark, TEST_BROWSER_HEADER } from './countMark'
import { isRobotBrowser } from './robotBrowser'

export async function isCountedVisitor(
  req: { headers: Headers },
  context: Pick<ApiContext, 'userId' | 'session'>
): Promise<boolean> {
  if (isRobotBrowser(req.headers.get('user-agent') ?? '')) return false
  if (req.headers.has(TEST_BROWSER_HEADER) || requestHasCountMark(req)) return false
  if (!context.userId) return true
  return !(await isAdminUser(context.userId, context.session?.user?.email))
}
