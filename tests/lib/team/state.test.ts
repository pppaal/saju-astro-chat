/** 사이트 상태 셋(볼 수 없다 · 고장 · 고장을 못 찾음) — 경계마다. */
import { describe, expect, it } from 'vitest'
import type { TeamCount, TeamNumbers } from '@/lib/team/numbers'
import {
  MIN_VISITORS_FOR_NO_RESULT,
  TEAM_CHECKS,
  teamState as stateOf,
  type CheckResult,
  type StateInput,
  type TeamCheck,
} from '@/lib/team/state'

/** 보통은 어제 하루를 빠짐없이 센 날이다. */
const teamState = (input: Omit<StateInput, 'countedAllDay'>, countedAllDay = true) =>
  stateOf({ ...input, countedAllDay })

const all = (result: CheckResult) =>
  Object.fromEntries(TEAM_CHECKS.map((c) => [c, result])) as Record<TeamCheck, CheckResult>

const count = (yesterday: number): TeamCount => ({ yesterday, last7: 200, last28: 800 })

/** 지어낸 숫자. */
const numbers = (over: Partial<TeamNumbers> = {}): TeamNumbers => ({
  visitors: count(30),
  results: count(10),
  signups: count(0),
  checkouts: count(0),
  buyers: count(0),
  ...over,
})

describe('teamState — working', () => {
  it('everything read and every check good: working, nothing left open', () => {
    expect(teamState({ numbers: numbers(), checks: all('ok') })).toEqual({
      state: 'working',
      reasons: [],
      notChecked: [],
      unsure: [],
      quiet: null,
    })
  })

  it('what is not built yet stays on the list: working, but never proven', () => {
    const s = teamState({ numbers: numbers(), checks: all('not_checked') })
    expect(s.state).toBe('working')
    expect(s.notChecked).toEqual([...TEAM_CHECKS])
  })

  it.each(['signups', 'checkouts', 'buyers'] as const)(
    'nobody in "%s" is a sentence for a person, never a state',
    (which) => {
      const s = teamState({
        numbers: numbers({ [which]: { yesterday: 0, last7: 0, last28: 0 } }),
        checks: all('ok'),
      })
      expect(s.state).toBe('working')
    }
  )

  it('a small share of visitors with a result is not a fault', () => {
    const s = teamState({
      numbers: numbers({ visitors: count(5000), results: count(1) }),
      checks: all('ok'),
    })
    expect(s.state).toBe('working')
  })
})

describe('teamState — broken comes from machines', () => {
  it.each([...TEAM_CHECKS])('%s: wrong is broken, wrong once is not', (check) => {
    const wrong = teamState({ numbers: numbers(), checks: { ...all('ok'), [check]: 'wrong' } })
    expect(wrong.state).toBe('broken')
    expect(wrong.reasons).toEqual([`${check}_wrong`])

    const once = teamState({ numbers: numbers(), checks: { ...all('ok'), [check]: 'wrong_once' } })
    expect(once.state).toBe('working')
    expect(once.unsure).toEqual([check])
  })

  it('a page that refuses to answer (403) is unknown, never broken', () => {
    const s = teamState({ numbers: numbers(), checks: { ...all('ok'), pages: 'unknown' } })
    expect(s.state).toBe('working')
    expect(s.unsure).toEqual(['pages'])
  })

  it('a whole day with visitors and not one result: broken from the smallest fair number on', () => {
    const at = (visitors: number, results: number) =>
      teamState({
        numbers: numbers({ visitors: count(visitors), results: count(results) }),
        checks: all('not_checked'),
      })
    const min = MIN_VISITORS_FOR_NO_RESULT
    expect(at(min, 0)).toMatchObject({
      state: 'broken',
      reasons: ['no_result_all_day'],
      quiet: null,
    })
    expect(at(min, 1)).toMatchObject({ state: 'working', quiet: null })
    expect(at(min - 1, 0)).toMatchObject({ state: 'working', quiet: 'too_few' })
    expect(at(1, 0)).toMatchObject({ state: 'working', quiet: 'too_few' })
    expect(at(1, 1)).toMatchObject({ state: 'working', quiet: null })
  })

  it('a day that was not counted completely never calls a missing result a fault', () => {
    const at = (visitors: number) =>
      teamState(
        {
          numbers: numbers({ visitors: count(visitors), results: count(0) }),
          checks: all('not_checked'),
        },
        false
      )
    const min = MIN_VISITORS_FOR_NO_RESULT
    expect(at(min * 10)).toMatchObject({ state: 'working', reasons: [], quiet: 'new_counts' })
    expect(at(min - 1)).toMatchObject({ state: 'working', quiet: 'too_few' })
    // 기계가 확인한 고장은 그대로 고장이다.
    const wrong = teamState(
      { numbers: numbers({ results: count(0) }), checks: { ...all('ok'), birthday: 'wrong' } },
      false
    )
    expect(wrong).toMatchObject({ state: 'broken', reasons: ['birthday_wrong'] })
  })

  it('no visitor at all is no fault', () => {
    const s = teamState({
      numbers: numbers({ visitors: count(0), results: count(0) }),
      checks: all('not_checked'),
    })
    expect(s).toMatchObject({ state: 'working', reasons: [], quiet: 'nobody_came' })
  })
})

describe('teamState — cannot see', () => {
  it.each(['visitors', 'results', 'signups', 'checkouts', 'buyers'] as const)(
    'one number that could not be read is enough: %s',
    (which) => {
      const s = teamState({ numbers: numbers({ [which]: null }), checks: all('ok') })
      expect(s).toMatchObject({ state: 'cannot_see', reasons: ['numbers_unread'], quiet: null })
    }
  )

  it('visitors unread and no result: not called broken', () => {
    const s = teamState({
      numbers: numbers({ visitors: null, results: count(0) }),
      checks: all('ok'),
    })
    expect(s.state).toBe('cannot_see')
  })

  it('a store that did not say whether it works: cannot see', () => {
    const s = teamState({ numbers: numbers(), checks: { ...all('ok'), storage: 'unknown' } })
    expect(s).toMatchObject({ state: 'cannot_see', reasons: ['storage_unknown'] })
  })

  it('a proven fault is told first, even when something else could not be seen', () => {
    const s = teamState({
      numbers: numbers({ buyers: null }),
      checks: { ...all('ok'), pages: 'wrong' },
    })
    expect(s).toMatchObject({ state: 'broken', reasons: ['pages_wrong', 'numbers_unread'] })
  })
})
