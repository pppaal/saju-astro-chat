/* "나의 2027 달력" 글꼴 — 루트 layout 은 self-hosted 글꼴만 쓰므로(빌드 때 Google Fonts 페치 실패 이력)
   /calendar layout 처럼 런타임 CDN link 만 이 라우트들에 넣는다(CSP 가 fonts.googleapis.com ·
   fonts.gstatic.com 허용). Hanken Grotesk(본문) · Newsreader(제목 serif) · Noto Serif KR(작은 한자 ·
   한글 태그 — unicode-range 조각만 내려받는다). */

const FONTS_HREF =
  'https://fonts.googleapis.com/css2?' +
  [
    'family=Hanken+Grotesk:wght@400;500;600;700',
    'family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400;1,6..72,500',
    'family=Noto+Serif+KR:wght@600;700',
    'display=swap',
  ].join('&')

export default function YearFonts() {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link rel="stylesheet" href={FONTS_HREF} />
    </>
  )
}
