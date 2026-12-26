/** 상담 메모의 앞뒤 — 무엇이 이미 한 이야기인가, 실패를 기록에 어떻게 남기나, 줄을 어떻게 적나. */
import { describe, expect, it } from 'vitest'
import { answeredQuestions, failedAt } from '@/lib/destiny/mustTell'
import { halves, listText, seasonText } from '@/lib/destiny/mustTell/text'

const turn = (role: string, content: string | null) => ({ role, content })

describe('answeredQuestions', () => {
  it('답을 받은 질문만, 오래된 것부터', () => {
    expect(
      answeredQuestions([
        turn('user', '첫 질문'),
        turn('assistant', '답'),
        turn('user', '끊긴 질문'),
        turn('assistant', ' '),
        turn('user', '두 번 보낸 질문'),
        turn('user', '둘째 질문'),
        turn('assistant', '답'),
        turn('user', '아직 답이 없는 질문'),
      ])
    ).toEqual(['첫 질문', '둘째 질문'])
    expect(answeredQuestions([])).toEqual([])
  })
  it('긴 대화는 뒤의 열둘만', () => {
    const long = Array.from({ length: 40 }, (_, i) => turn(i % 2 ? 'assistant' : 'user', `${i}`))
    expect(answeredQuestions(long)).toHaveLength(12)
    expect(answeredQuestions(long).at(-1)).toBe('38')
  })
})

describe('failedAt', () => {
  it('오류의 이름과 자리만 — 글에 든 생일은 남지 않는다', () => {
    const line = failedAt(new TypeError('no pillars for 1988-08-21 07:30'))
    expect(line).toMatch(/^TypeError at /)
    expect(line).not.toMatch(/1988|pillars/)
    expect(failedAt('1988-08-21')).toBe('unknown')
  })
})

describe('줄', () => {
  it('사실이 없는 쪽은 빠지고, 줄이 없으면 메모도 없다', () => {
    expect(halves(['a', 'b'], [], 'en')).toBe('Saju a, b')
    expect(halves([], ['a'], 'ko')).toBe('점성 a')
    expect(halves([], [], 'ko')).toBe('')
    expect(listText([], 'ko')).toBe('')
  })
  it('계절의 이름 — 해를 넘는 겨울과 지금 지나는 계절', () => {
    const spring = { year: 2027, month: 3, from: '2027-03-01', through: '2027-05-31' }
    const winter = { year: 2026, month: 12, from: '2026-12-01', through: '2027-02-28' }
    expect(seasonText(spring, '2026-12-26', 'en')).toBe('March to May 2027')
    expect(seasonText(spring, '2026-12-26', 'ko')).toBe('2027년 봄(3월~5월)')
    expect(seasonText(winter, '2026-11-02', 'en')).toBe('December 2026 to February 2027')
    expect(seasonText(winter, '2026-11-02', 'ko')).toBe('2026년 겨울(2026년 12월~2027년 2월)')
    expect(seasonText(winter, '2026-12-26', 'en')).toBe('now to February 2027')
    expect(seasonText(winter, '2026-12-26', 'ko')).toBe('2026년 겨울(지금부터 2027년 2월까지)')
    const late = { ...winter, from: '2027-01-05', cut: true }
    expect(seasonText(late, '2026-11-02', 'en')).toBe('January 5 to February 28, 2027')
    expect(seasonText(late, '2026-11-02', 'ko')).toBe('2027년 초(1월 5일~2월 28일)')
  })
})
