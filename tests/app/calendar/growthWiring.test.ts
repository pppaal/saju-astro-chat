/**
 * /calendar 성장 배선(성장 계획 #2 · #3) — 서버 페이지가 넘기는 것만 본다(화면 동작은 컴포넌트 테스트).
 *  - 생일 폼(ColdCalendarGate → BirthGate) 두 곳 모두 'calendar.form_view' 를 단다.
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

  // 성장 계획 #4 — 두 손님 분기(쉬운 달력 · 킬 스위치) 모두 같은 처음 화면(ColdCalendarGate)을 쓰고,
  // 그 화면의 BirthGate 가 폼 보기를 센다.
  it('every guest branch on /calendar uses the cold gate, which reports the form view', () => {
    expect(page).not.toMatch(/<BirthGate\b/)
    expect(
      page.match(/kind === 'guest'\) return <ColdCalendarGate lang=\{\w+\.lang\} \/>/g)
    ).toHaveLength(2)
    const cold = read('src/app/calendar/ColdCalendarGate.tsx')
    const gates = cold.match(/<BirthGate[\s\S]*?\/>/g) ?? []
    expect(gates).toHaveLength(1)
    expect(gates[0]).toContain('formViewEvent="calendar.form_view"')
    expect(gates[0]).toContain('cancelHref={COLD_CALENDAR_EXAMPLE_HREF}')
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
