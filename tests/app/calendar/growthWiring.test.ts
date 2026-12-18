/**
 * /calendar 성장 배선(성장 계획 #2 · #3) — 서버 페이지가 넘기는 것만 본다(화면 동작은 컴포넌트 테스트).
 *  - 생일 폼(BirthGate) 두 곳 모두 'calendar.form_view' 를 단다.
 *  - 2027 교차 링크는 판매 플래그가 켜졌을 때만('/2027').
 *  - 예시 달(/calendar/preview)은 교차 링크를 넘기지 않는다(예시 사람의 2027 이 아니므로).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8')

describe('/calendar growth wiring', () => {
  const page = read('src/app/calendar/page.tsx')
  const preview = read('src/app/calendar/preview/page.tsx')

  it('every BirthGate on /calendar reports the form view', () => {
    const gates = page.match(/<BirthGate[\s\S]*?\/>/g) ?? []
    expect(gates.length).toBeGreaterThan(0)
    for (const g of gates) expect(g).toContain('formViewEvent="calendar.form_view"')
  })

  it('links to /2027 only while the year sales flag is on', () => {
    expect(page).toContain("yearHref={isYearReportEnabled() ? '/2027' : undefined}")
    expect(page).toMatch(
      /import \{[^}]*isYearReportEnabled[^}]*\} from '@\/lib\/destiny\/yearReport\/config'/
    )
  })

  it('the sample month passes no 2027 link', () => {
    expect(preview).not.toContain('yearHref')
  })
})
