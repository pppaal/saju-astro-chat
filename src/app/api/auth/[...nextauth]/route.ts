export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

import type { NextRequest } from 'next/server'
import { handlers } from '@/lib/auth/nextAuth'
import { isEmailCodeCallbackPath, isEmailCodeLoginEnabled } from '@/lib/auth/emailCode/config'

// 구조분해 export(const { GET, POST } = handlers)는 docs:sync 의 라우트
// 메서드 스캐너가 인식하지 못해 명시적 개별 export 로 둔다.
export const GET = handlers.GET

// 이메일 코드 로그인이 꺼져 있으면 그 확인 경로(/api/auth/callback/email-code)는 404 —
// provider 도 등록되지 않지만, Auth.js 의 설정 오류 리다이렉트 대신 "없는 경로"로 답한다.
export const POST = async (req: NextRequest): Promise<Response> => {
  if (!isEmailCodeLoginEnabled() && isEmailCodeCallbackPath(new URL(req.url).pathname)) {
    return Response.json({ error: 'not_found' }, { status: 404 })
  }
  return handlers.POST(req)
}
