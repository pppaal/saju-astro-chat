#!/usr/bin/env node

import { readFileSync } from 'node:fs'

const BASE_URL = process.env.SSR_TEST_BASE_URL || 'http://127.0.0.1:3000'

// 한국어 서빙 여부는 src/i18n/localeSwitch.ts 의 KO_SWITCH 하나가 정한다(owner decision 20).
// 이 스크립트는 TS 를 import 할 수 없으므로 소스에서 리터럴을 읽는다 — 못 읽으면 실패시켜
// 스위치 선언이 바뀌었는데 검사가 조용히 엉뚱한 쪽을 보는 일을 막는다.
function readKoSwitch() {
  const src = readFileSync(new URL('../src/i18n/localeSwitch.ts', import.meta.url), 'utf8')
  const match = src.match(/const\s+KO_SWITCH\s*:\s*boolean\s*=\s*(true|false)\b/)
  if (!match) {
    throw new Error('cannot read KO_SWITCH from src/i18n/localeSwitch.ts')
  }
  return match[1] === 'true'
}

const KO_FORBIDDEN_EN_TOKENS = ['Pricing', 'Get started', "Today's", 'Total Visitors', 'Members']
const HOME_FORBIDDEN_STRINGS = ['#### 주요 키워드']
const MOJIBAKE_TOKENS = ['ðŸ', 'âœ¨', 'ï¸']

function extractVisibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

async function fetchPage(path, options = {}) {
  // Mimic a real browser navigation: the locale middleware only sets the
  // x-locale header (used for SSR language) when the request accepts
  // text/html. Without this, requests fall through as `*/*` and the page
  // renders in the default locale, which would falsely fail the KO checks.
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      ...options.headers,
    },
  })
  return {
    status: response.status,
    html: await response.text(),
    location: response.headers.get('location') || '',
  }
}

function checkConsecutiveQuestionMarks(path, html) {
  if (/\?{4,}/.test(html)) {
    throw new Error(`${path} contains repeated question-mark placeholders`)
  }
}

function checkHomeSeoDump(html) {
  const found = HOME_FORBIDDEN_STRINGS.filter((needle) => html.includes(needle))
  if (found.length > 0) {
    throw new Error(`/ contains forbidden SEO keyword dump: ${found.join(', ')}`)
  }
}

function checkKoPurity(visibleText) {
  const found = KO_FORBIDDEN_EN_TOKENS.filter((token) =>
    new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(visibleText)
  )
  if (found.length > 0) {
    throw new Error(`/ KO HTML contains forbidden EN tokens: ${found.join(', ')}`)
  }
}

// 언어 토글처럼 lang="ko" 로 표시한 요소는 '한국어로 전환' 처럼 바꿀 언어로 쓰는 게 맞다
// (WCAG 3.1.2 — HomeNav). EN 순도 검사에서는 그 요소의 글자를 뺀다.
function stripLangKoElements(html) {
  return html.replace(/<(span|a|button)\b[^>]*\blang="ko"[^>]*>[\s\S]*?<\/\1>/gi, ' ')
}

function checkEnPurity(visibleText) {
  if (/[가-힣]/.test(visibleText)) {
    throw new Error('/ EN HTML contains Korean characters')
  }
}

function checkDestinyMapMojibake(html) {
  const found = MOJIBAKE_TOKENS.filter((token) => html.includes(token))
  if (found.length > 0) {
    throw new Error(`/destiny-map contains mojibake token(s): ${found.join(', ')}`)
  }
}

async function main() {
  let failed = false

  try {
    const enHome = await fetchPage('/', {
      headers: { 'accept-language': 'en' },
      redirect: 'follow',
    })
    if (enHome.status !== 200) {
      throw new Error(`/ EN returned status ${enHome.status}`)
    }
    const enVisible = extractVisibleText(stripLangKoElements(enHome.html))
    checkEnPurity(enVisible)
    checkConsecutiveQuestionMarks('/', enHome.html)
    checkHomeSeoDump(enHome.html)
    console.log('[PASS] / EN language purity + placeholder checks')
  } catch (error) {
    failed = true
    console.error(`[FAIL] ${error.message}`)
  }

  try {
    const koEnabled = readKoSwitch()
    // 한국어 브라우저 신호(Accept-Language + locale 쿠키)를 모두 실어 보낸다.
    const koHome = await fetchPage('/', {
      headers: { 'accept-language': 'ko-KR,ko;q=0.9', cookie: 'locale=ko' },
      redirect: 'follow',
    })
    if (koHome.status !== 200) {
      throw new Error(`/ KO returned status ${koHome.status}`)
    }
    checkConsecutiveQuestionMarks('/', koHome.html)
    if (koEnabled) {
      checkKoPurity(extractVisibleText(koHome.html))
      console.log('[PASS] / KO language purity + placeholder checks')
    } else {
      // 영어 전용: 한국어 브라우저도 영어 화면(<html lang="en">, 한글 없음)을 받아야 한다.
      if (!/<html[^>]*\blang="en"/i.test(koHome.html)) {
        throw new Error('/ with a Korean browser did not render <html lang="en"> (EN-only)')
      }
      checkEnPurity(extractVisibleText(stripLangKoElements(koHome.html)))
      const koPath = await fetchPage('/ko', { redirect: 'manual' })
      if (koPath.status !== 308 || !/^(https?:\/\/[^/]+)?\/(\?|$)/.test(koPath.location)) {
        throw new Error(`/ko should 308 to / while KO is off (got ${koPath.status} ${koPath.location})`)
      }
      console.log('[PASS] / Korean browser gets English + /ko 308 (EN-only)')
    }
  } catch (error) {
    failed = true
    console.error(`[FAIL] ${error.message}`)
  }

  try {
    const destinyMap = await fetchPage('/destiny-map', { redirect: 'follow' })
    if (destinyMap.status !== 200) {
      throw new Error(`/destiny-map returned status ${destinyMap.status}`)
    }
    checkConsecutiveQuestionMarks('/destiny-map', destinyMap.html)
    checkDestinyMapMojibake(destinyMap.html)
    console.log('[PASS] /destiny-map mojibake + placeholder checks')
  } catch (error) {
    failed = true
    console.error(`[FAIL] ${error.message}`)
  }

  if (failed) {
    process.exit(1)
  }

  console.log('SSR placeholder check passed.')
}

main().catch((error) => {
  console.error(`SSR placeholder check failed: ${error.message}`)
  process.exit(1)
})
