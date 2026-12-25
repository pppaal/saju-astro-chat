/**
 * 두 글꼴을 글보다 먼저 부른다. 서버 부품에서 부르는 preload()는 응답이 흐르는 동안 불려 head 에 남지
 * 않을 때가 있다 — 그러면 뼈대가 대체 글꼴로 먼저 그려지고, 글꼴이 오면 머리말 줄 수가 바뀌어 화면이
 * 튄다. 링크로 적으면 첫 HTML 에 늘 있다.
 */
export function EarlyFonts() {
  return ['newsreader-headline-latin', 'instrument-sans-latin'].map((file) => (
    <link
      key={file}
      rel="preload"
      href={`/fonts/v1/${file}.woff2`}
      as="font"
      type="font/woff2"
      crossOrigin="anonymous"
    />
  ))
}
