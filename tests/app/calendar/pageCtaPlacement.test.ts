/**
 * /calendar 페이지 — 상담사 CTA 를 셸(100dvh · overflow hidden) *뒤* 에 두지 않는다
 * (캘린더 감사 ui-run-01). PreviewClient 의 footer 로 넘겨 티어 스크롤 안에서 렌더한다.
 * (푸시 배너는 position: fixed 라 셸 밖에 둬도 보인다.)
 * CTA 는 이 화면이 그린 사람을 싣는다(consistency-10). 페이지는 서버 컴포넌트(세션·DB)라
 * 소스 구조로 잠근다 — 셸 쪽 동작은 tests/components/calendar/shell/tierFooter.test.tsx.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const src = readFileSync(path.join(process.cwd(), 'src/app/calendar/page.tsx'), 'utf8')

describe('/calendar page — CTA lives inside the tier scroller', () => {
  it('passes the CTA to PreviewClient as its footer prop', () => {
    const open = src.indexOf('<PreviewClient')
    const footer = src.indexOf('footer={', open)
    const cta = src.indexOf('<CounselorCTA', open)
    expect(open).toBeGreaterThan(-1)
    expect(footer).toBeGreaterThan(open)
    expect(cta).toBeGreaterThan(footer)
    // PreviewClient 를 닫는 '/>' 는 CTA 뒤에 — CTA 가 셸의 형제로 따로 붙지 않는다.
    const closeAfterCta = src.indexOf('\n      />', cta)
    expect(closeAfterCta).toBeGreaterThan(cta)
    expect(src.slice(closeAfterCta)).not.toMatch(/<CounselorCTA/)
  })

  it('hands the rendered birth to the CTA instead of letting it read localStorage', () => {
    expect(src).toMatch(/<CounselorCTA[^>]*\bbirth=\{counselorBirth\}/)
  })
})
