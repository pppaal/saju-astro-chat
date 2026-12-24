/**
 * 사람이 아닌 브라우저를 이름(User-Agent)으로 알아본다 — 방문·단계 수에서 뺀다.
 *
 * 스스로 이름을 밝히는 것만 거른다. 사람이 쓰는 브라우저와 앱 안 브라우저는 하나도 걸리면 안 된다
 * (tests/lib/analytics/robotBrowser.test.ts 가 양쪽 이름으로 확인한다). import 가 없다.
 */

const ROBOT = new RegExp(
  [
    // 처음부터 걸러 온 이름 (CUBOT 은 사람이 쓰는 휴대폰 상표다)
    '(?<!cu)bot|crawl|spider|slurp|bingpreview|facebookexternalhit',
    // 이름에 bot 이 없는 검색·AI·미리보기 수집기
    'inspectiontool|googleother|mediapartners|read-aloud|microsoftpreview|meta-external|facebookcatalog',
    // 네이버 검색 수집기 · 링크 미리보기(왓츠앱은 이름이 맨 앞에 온다 — 사람은 휴대폰 브라우저로 연다)
    '\\byeti/|^whatsapp/',
    'chatgpt-user|claude-user|perplexity-user|cohere-ai|anthropic-ai|ia_archiver|skypeuripreview|embedly|iframely',
    // 화면 없이 도는 브라우저와 테스트 도구
    'headless|playwright|puppeteer|phantomjs|selenium|webdriver|cypress|jsdom|happydom|prerender|rendertron|screenshot',
    // 속도·가동 점검 서비스
    'lighthouse|page ?speed|webpagetest|ptst/|gtmetrix|pingdom|statuscake|uptime|synthetics|checkly|site24x7',
    // 스크립트 — 이름이 맨 앞에 온다(앱 안 브라우저의 뒤쪽 꼬리표와 헷갈리지 않게 앞만 본다)
    '^(?:curl|wget|python|scrapy|go-http-client|libwww|java|okhttp|axios|node|undici|postman|insomnia)',
  ].join('|'),
  'i'
)

export function isRobotBrowser(userAgent: string): boolean {
  return ROBOT.test(userAgent)
}
