/**
 * 출생 쿼리 결과 화면 — 방문 비콘이 따로 세는 고정 가상 경로(성장 계획 #3). 쿼리 값은 경로에 없다.
 */
import { describe, it, expect } from 'vitest'
import {
  resultViewKey,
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

  it('/integrated-report and /destiny work the same way', () => {
    for (const page of ['/integrated-report', '/destiny']) {
      expect(resultViewPath(page, 'date=1992-03-14&tu=1&lang=en')).toBe(`${page}/result`)
      expect(resultViewPath(page, 'lang=en')).toBeNull()
      expect(resultViewPath(page, 'date=')).toBeNull()
    }
  })

  it('the form / landing (no date, or empty date) is not a result', () => {
    expect(resultViewPath('/calendar', '')).toBeNull()
    expect(resultViewPath('/calendar', 'utm_source=threads')).toBeNull()
    expect(resultViewPath('/2027', 'date=')).toBeNull()
    expect(resultViewPath('/2027', 'date=%20')).toBeNull()
  })

  it('/2027 without vtz is the tz bridge (Loading…), not the preview', () => {
    expect(resultViewPath('/2027', 'date=1988-11-02&tu=1&tz=America%2FChicago&lang=en')).toBeNull()
    // 기기 tz 를 못 읽은 다리는 'unknown' 을 싣는다 — 그래도 미리보기 화면이다.
    expect(resultViewPath('/2027', 'date=1988-11-02&tu=1&vtz=unknown')).toBe('/2027/result')
    // /calendar 엔 다리가 없다.
    expect(resultViewPath('/calendar', 'date=1988-11-02&tu=1')).toBe('/calendar/result')
  })

  it('the compare key keeps only the birth fields (vtz, lang, name, place and utm do not count)', () => {
    const base =
      'date=1992-03-14&time=08%3A30&tu=0&lat=30.2672&lng=-97.7431&tz=America%2FChicago&gender=female'
    const k = resultViewKey('/2027', `${base}&lang=en&vtz=America%2FChicago`)
    expect(k).not.toBeNull()
    expect(resultViewKey('/2027', `${base}&vtz=America%2FNew_York&name=Ann&place=Austin`)).toBe(k)
    expect(resultViewKey('/2027', `${base}&vtz=x&utm_source=threads`)).toBe(k)
    expect(k).not.toContain('Ann')
    // 다른 출생 값이면 다른 결과.
    expect(resultViewKey('/2027', base.replace('female', 'male') + '&vtz=x')).not.toBe(k)
    // 결과 화면이 아니면 키도 없다.
    expect(resultViewKey('/2027', base)).toBeNull()
    expect(resultViewKey('/calendar/preview', base)).toBeNull()
  })

  it('other pages never get a virtual path', () => {
    expect(resultViewPath('/calendar/preview', 'date=1992-03-14')).toBeNull()
    expect(resultViewPath('/tarot/daily', 'date=1992-03-14')).toBeNull()
    expect(resultViewPath(null, 'date=1992-03-14')).toBeNull()
  })

  it('virtual paths carry no query and are shown on their own in the admin free funnel', () => {
    for (const v of Object.values(RESULT_VIEW_PATHS)) {
      expect(v).toMatch(/^\/[a-z0-9/-]+$/)
      expect(FREE_TOOL_DETAIL_PATHS as readonly string[]).toContain(v)
    }
    expect(RESULT_VIEW_VIRTUAL_PATHS).toEqual([
      '/calendar/result',
      '/2027/result',
      '/integrated-report/result',
      '/destiny/result',
    ])
  })
})
