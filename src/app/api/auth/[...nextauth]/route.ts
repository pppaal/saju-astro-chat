export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

import { handlers } from '@/lib/auth/nextAuth'

// 공통 API 미들웨어 없이 공개된 GET/POST 가 정상이다 — Auth.js 가 자체 CSRF 토큰과 OAuth
// state/PKCE 를 검사하고(proxy 도 /api/auth 의 CSRF 를 의도적으로 건너뜀), 로그인은 Google
// OAuth 뿐이라 비밀번호 엔드포인트가 없다. 감사 예외 사유: scripts/audit-api-routes.mjs.

// 구조분해 export(const { GET, POST } = handlers)는 docs:sync 의 라우트
// 메서드 스캐너가 인식하지 못해 명시적 개별 export 로 둔다.
export const GET = handlers.GET
export const POST = handlers.POST
