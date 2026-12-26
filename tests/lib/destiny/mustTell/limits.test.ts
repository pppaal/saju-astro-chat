/**
 * '언제까지'로 말한 때 — 말한 끝 안의 해나 동안, 너무 먼 때와 이미 지난 때, 나이도 해도 아닌 수.
 */
import { describe, expect, it } from 'vitest'
import { askedLimit, withoutLimit } from '@/lib/destiny/mustTell/limits'

const at = { today: '2026-12-25', birthYear: 1990 }
const said = (text: string, opts = at) => {
  const limit = askedLimit(text, opts)
  if (!limit) return 'none'
  const { years, span, ...marks } = limit
  return [
    ...(years.length > 2 ? [`${years[0]}-${years[years.length - 1]}`] : years),
    span ? `${span.from}~${span.through}` : '',
    ...Object.keys(marks),
  ]
    .filter(Boolean)
    .join(' ')
}

describe('언제까지라고 말한 끝', () => {
  it.each([
    ['40세 이전에 결혼할까요', '2026-2029'],
    ["by the time i'm 40", '2026-2030'],
    ['3년 안에 집을 살 수 있을까요', '2026-2029'],
    ['before 2029', '2026-2028'],
    ['여섯 달 안에 이직할까요', '2026-12-25~2027-06-25 only'],
    ['내년 상반기', '2027-01-01~2027-06-30 only'],
    ['next quarter vs q2 2027', '2027-04-01~2027-06-30'],
    ['올해 안에', '2026-12-25~2026-12-31 only'],
    ['상반기가 나을까요 하반기가 나을까요', '2027'],
  ])('%s → %s', (text, want) => expect(said(text)).toBe(want))
  it('세기에는 너무 먼 때와 이미 지난 때', () => {
    expect(said('will i be rich by 60')).toBe('far')
    expect(said('서른 전에 결혼할까요')).toBe('past')
  })
  it('시각, 사람과 돈의 수는 끝이 아니다', () => {
    for (const text of ['before 10am', 'by 30 people', 'by 50%', '35명 안에 들까요'])
      expect(said(text), text).toBe('none')
  })
  it('끝을 지우면 남는 말', () => {
    expect(withoutLimit('여섯 달 안에는요?').trim()).toBe('는요?')
  })
})
