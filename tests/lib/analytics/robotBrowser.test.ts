// 로봇·테스트 브라우저 이름은 거르고, 사람이 쓰는 브라우저와 앱 안 브라우저는 하나도 거르지 않는다.

import { describe, expect, it } from 'vitest'
import { isRobotBrowser } from '@/lib/analytics/robotBrowser'

const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15'
const ANDROID = `Mozilla/5.0 (Linux; Android 15; SM-S928N Build/AP3A.240905.015; wv) ${CHROME}`

const PEOPLE: Record<string, string> = {
  'Chrome on Windows': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Safari/537.36`,
  'Edge on Windows': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Safari/537.36 Edg/140.0.0.0`,
  'Opera on Mac': `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${CHROME} Safari/537.36 OPR/120.0.0.0`,
  'Safari on Mac':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  'Firefox on Linux': 'Mozilla/5.0 (X11; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0',
  'Safari on iPhone': `${IPHONE} (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1`,
  'Chrome on iPhone': `${IPHONE} (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`,
  'Google app on iPhone': `${IPHONE} (KHTML, like Gecko) GSA/380.0.0 Mobile/15E148 Safari/604.1`,
  'Chrome on Android': `Mozilla/5.0 (Linux; Android 10; K) ${CHROME} Mobile Safari/537.36`,
  'Samsung Internet': `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`,
  Whale: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Whale/4.33.325.12 Safari/537.36`,
  DuckDuckGo: `Mozilla/5.0 (Linux; Android 10; K) ${CHROME} Mobile DuckDuckGo/5 Safari/537.36`,
  Yandex: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} YaBrowser/25.8.0.0 Safari/537.36`,
  Instagram: `${IPHONE} (KHTML, like Gecko) Mobile/15E148 Instagram 395.0.0.23.87 (iPhone16,2; iOS 18_5; ko_KR; ko; scale=3.00; 1290x2796; 758000000)`,
  Threads: `${IPHONE} (KHTML, like Gecko) Mobile/15E148 Barcelona 395.0.0.30.84`,
  Facebook: `${ANDROID} Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/520.0.0.38.109;]`,
  TikTok: `${ANDROID} Mobile Safari/537.36 trill_410203 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly ByteLocale/en`,
  X: `${IPHONE} (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/11.12`,
  Pinterest: `${IPHONE} (KHTML, like Gecko) Mobile/15E148 [Pinterest/iOS]`,
  Snapchat: `${IPHONE} (KHTML, like Gecko) Mobile/15E148 Snapchat/13.50.0.0 (like Safari/604.1)`,
  Reddit: `${ANDROID} Mobile Safari/537.36 Reddit/Version 2025.30.0/Build 2530000/Android 15`,
  LinkedIn: `${ANDROID} Mobile Safari/537.36 [LinkedInApp]/4.1.1080`,
  KakaoTalk: `${ANDROID} Mobile Safari/537.36 KAKAOTALK/25.7.2 (INAPP)`,
  Naver: `${ANDROID} Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.14.40)`,
  Line: `${ANDROID} Mobile Safari/537.36 Line/15.12.0/IAB`,
  WhatsApp: `${ANDROID} Mobile Safari/537.36 WhatsApp/2.25.20.80`,
  'a phone of the brand CUBOT': `Mozilla/5.0 (Linux; Android 11; CUBOT KING KONG 5 Pro) ${CHROME} Mobile Safari/537.36`,
  'an app that adds its own network name at the end': `${ANDROID} Mobile Safari/537.36 okhttp/4.12.0`,
}

const ROBOTS: Record<string, string> = {
  Googlebot: `Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) ${CHROME} Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)`,
  Bing: `Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36`,
  Baidu: 'Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)',
  Naver: 'Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)',
  'link preview of WhatsApp': 'WhatsApp/2.23.20.0',
  'link preview of Facebook':
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'Google page check': `Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)`,
  GoogleOther: `Mozilla/5.0 (compatible; GoogleOther)`,
  'AI fetcher of Meta':
    'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
  ChatGPT:
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
  'Chrome without a window': `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/140.0.0.0 Safari/537.36`,
  Playwright: 'Playwright/1.55.0 (x64; ubuntu 24.04) node/22.18',
  PhantomJS:
    'Mozilla/5.0 (Unknown; Linux x86_64) AppleWebKit/538.1 (KHTML, like Gecko) PhantomJS/2.1.1 Safari/538.1',
  Cypress: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Cypress/14.5.0 Chrome/130.0.0.0 Electron/33.0.0 Safari/537.36`,
  jsdom: 'Mozilla/5.0 (linux) AppleWebKit/537.36 (KHTML, like Gecko) jsdom/26.1.0',
  Lighthouse: `Mozilla/5.0 (Linux; Android 11; moto g power (2022)) ${CHROME} Mobile Safari/537.36 Chrome-Lighthouse`,
  WebPageTest: `Mozilla/5.0 (X11; Linux x86_64) ${CHROME} Safari/537.36 PTST/250801.120000`,
  'an uptime service': 'Mozilla/5.0+(compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)',
  curl: 'curl/8.5.0',
  Python: 'python-requests/2.32.3',
  Node: 'node',
}

describe('isRobotBrowser', () => {
  it.each(Object.entries(PEOPLE))('a person with %s is not a robot', (_name, ua) => {
    expect(isRobotBrowser(ua)).toBe(false)
  })

  it.each(Object.entries(ROBOTS))('%s is a robot', (_name, ua) => {
    expect(isRobotBrowser(ua)).toBe(true)
  })

  it('no name at all is not called a robot (as before)', () => {
    expect(isRobotBrowser('')).toBe(false)
  })
})
