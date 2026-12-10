// src/lib/share/shareUtm.ts
//
// 공유 경로의 링크 꼬리표 — 공유 결과 페이지(/r/[token])의 CTA 와 공유 이미지의 QR 이
// 무료 도구로 사람을 보낼 때 utm_source=share&utm_medium=<surface> 를 붙인다. 방문 비콘이
// 이 값을 PageView 에 남겨, 어드민 방문자 화면에서 '공유로 온 방문'을 셀 수 있다.
// surface = 어디서 눌렀나: 공유 종류(tarot·compatibility·calendar·day·life·report) 또는
// 공유 이미지 QR('<종류>-qr'). 순수 함수, 서버/클라 공용.

export type ShareKind = 'tarot' | 'compatibility' | 'calendar' | 'day' | 'life' | 'report'
export type ShareSurface = ShareKind | `${ShareKind}-qr`

/** href(상대/절대) 에 utm_source=share&utm_medium=<surface> 를 붙인다(기존 쿼리·해시 보존). */
export function withShareUtm(href: string, surface: ShareSurface): string {
  const hashAt = href.indexOf('#')
  const base = hashAt >= 0 ? href.slice(0, hashAt) : href
  const hash = hashAt >= 0 ? href.slice(hashAt) : ''
  const sep = base.includes('?') ? (base.endsWith('?') || base.endsWith('&') ? '' : '&') : '?'
  return `${base}${sep}utm_source=share&utm_medium=${encodeURIComponent(surface)}${hash}`
}
