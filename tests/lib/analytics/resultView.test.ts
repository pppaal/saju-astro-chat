/**
 * 출생 쿼리 결과 화면 — 방문 비콘이 따로 세는 고정 가상 경로(성장 계획 #3). 쿼리 값은 경로에 없다.
 */
import { describe, it, expect } from 'vitest'
import {
  resultViewPath,
  RESULT_VIEW_PATHS,
  RESULT_VIEW_VIRTUAL_PATHS,
} from '@/lib/analytics/resultView'
import { FREE_TOOL_DETAIL_PATHS } from '@/lib/free/freeToolPaths'

describe('resultViewPath', () => {
  it('a birth-query result on /calendar or /2027 → its fixed virtual path', () => {
    expect(resultViewPath('/calendar', 'date=1992-03-14&time=08:30&tz=America%2FChicago')).toBe(
      '/calendar/result'
    )
    expect(resultViewPath('/2027', 'date=1988-11-02&tu=1&vtz=America%2FChicago')).toBe(
      '/2027/result'
    )
  })

  it('the form / landing (no date, or empty date) is not a result', () => {
    expect(resultViewPath('/calendar', '')).toBeNull()
    expect(resultViewPath('/calendar', 'utm_source=threads')).toBeNull()
    expect(resultViewPath('/2027', 'date=')).toBeNull()
    expect(resultViewPath('/2027', 'date=%20')).toBeNull()
  })

  it('other pages never get a virtual path', () => {
    expect(resultViewPath('/calendar/preview', 'date=1992-03-14')).toBeNull()
    expect(resultViewPath('/destiny', 'date=1992-03-14')).toBeNull()
    expect(resultViewPath(null, 'date=1992-03-14')).toBeNull()
  })

  it('virtual paths carry no query and are shown on their own in the admin free funnel', () => {
    for (const v of Object.values(RESULT_VIEW_PATHS)) {
      expect(v).toMatch(/^\/[a-z0-9/]+$/)
      expect(FREE_TOOL_DETAIL_PATHS as readonly string[]).toContain(v)
    }
    expect(RESULT_VIEW_VIRTUAL_PATHS).toEqual(['/calendar/result', '/2027/result'])
  })
})
