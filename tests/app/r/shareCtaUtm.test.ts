/**
 * 공유 결과 페이지(/r/[token])의 모든 링크는 utm_source=share&utm_medium=<공유 종류> 를
 * 단다 — 방문 비콘이 이 값을 PageView 에 남겨 어드민 '출처별 방문'에서 공유 유입을 센다.
 * (서버 컴포넌트라 렌더 대신 소스를 본다 — 새 CTA 가 꼬리표 없이 추가되는 회귀 방지.)
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const SRC = fs.readFileSync(path.resolve(process.cwd(), 'src/app/r/[token]/page.tsx'), 'utf8')
const page = SRC.slice(SRC.indexOf('export default async function SharedReadingPage'))

describe('/r/[token] share page CTAs carry share UTM tags', () => {
  it('every href in the page goes through withShareUtm', () => {
    const hrefs = page.match(/href=\{?[^\n]*/g) ?? []
    expect(hrefs.length).toBeGreaterThanOrEqual(12)
    for (const h of hrefs) expect(h, h).toMatch(/^href=\{withShareUtm\(/)
  })

  it('each share kind tags its own surface', () => {
    for (const kind of ['compatibility', 'calendar', 'report', 'day', 'life', 'tarot']) {
      expect(page, kind).toMatch(new RegExp(`withShareUtm\\([^\\n]*'${kind}'\\)`))
    }
  })

  // 성장 계획 #2 — 달력 · 하루 공유를 본 사람은 무료 달력(/calendar)으로 바로 간다(예전 /free 허브).
  // 인생 곡선을 본 사람은 도구 목록(/free)이 아니라 자기 곡선이 있는 /destiny 로 간다.
  it('calendar and day share CTAs open the free calendar; life opens /destiny', () => {
    expect(page).toContain("withShareUtm('/calendar', 'calendar')")
    expect(page).toContain("withShareUtm('/calendar', 'day')")
    expect(page).not.toContain("withShareUtm('/free', 'calendar')")
    expect(page).not.toContain("withShareUtm('/free', 'day')")
    expect(page).toContain("withShareUtm('/destiny', 'life')")
    expect(page).toContain('See your own calendar free')
    expect(page).not.toMatch(/score free|today’s score/)
  })

  it('the invite links keep their invite param (tags are appended, not replacing it)', () => {
    expect(page).toContain('`/compatibility/free?invite=${token}`')
    expect(page).toContain('`/integrated-report?invite=${encodeURIComponent(token)}`')
  })
})
