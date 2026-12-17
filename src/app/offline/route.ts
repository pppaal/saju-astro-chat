// /offline — 서비스워커가 프리캐시해 두는 오프라인 폴백 문서.
//
// Next 페이지(루트 레이아웃 + JS 청크)가 아니라 자체 완결 HTML 을 돌려준다 — 오프라인에선
// 청크가 캐시에 없어 예전 페이지가 하이드레이션되지 못했고, 그래서 '다시 시도'와 자동
// 새로고침이 동작하지 않았다(FX-10). 문서 본문 · 로케일 · 동작은 lib/pwa/offlinePage.ts.

import { offlineLocaleFromHeaders, renderOfflineHtml } from '@/lib/pwa/offlinePage'

export const dynamic = 'force-dynamic'

export function GET(req: Request): Response {
  const locale = offlineLocaleFromHeaders(req.headers)
  // proxy 가 text/html 요청에만 x-nonce 를 넣고 같은 nonce 로 CSP 를 붙인다.
  const nonce = req.headers.get('x-nonce')
  return new Response(renderOfflineHtml({ locale, nonce }), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // 프리캐시는 SW 가 {cache:'reload'} 로 따로 받는다 — HTTP 캐시엔 남기지 않는다.
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
