/**
 * 질문 속 해·나이·나이대 파서 — 그해 달마다(YEAR DETAIL)를 붙일 해를 고른다(결정론).
 * 시계·돈·세기·세대 같은 숫자는 해가 아니고, '언제 결혼해요?'는 아무것도 내지 않는다.
 */
import { describe, it, expect } from 'vitest'
import { mentionedYears, pickDetailYears } from '@/lib/destiny/lifeYearQuery'

const BIRTH = 1992
const NOW = 2026
const yrs = (t: string) => mentionedYears(t, BIRTH, NOW)

describe('mentionedYears', () => {
  it('calendar years, EN and KO', () => {
    expect(yrs('What happens in 2031?')).toEqual([2031])
    expect(yrs('2031년 운은 어때요?')).toEqual([2031])
    expect(yrs('Why was 2019 so hard for me?')).toEqual([2019])
    expect(yrs('Compare 2019 and 2031')).toEqual([2019, 2031])
  })

  it('ages: at / age / aged / turn / when I am / years old; KO 살·세', () => {
    expect(yrs('What changes at 45?')).toEqual([2037])
    expect(yrs('what about age 50')).toEqual([2042])
    expect(yrs('When I turn 40, will work improve?')).toEqual([2032])
    expect(yrs("when I'm 38")).toEqual([2030])
    expect(yrs('I was 27 years old then')).toEqual([2019])
    expect(yrs('45살에 뭐가 바뀌어요?')).toEqual([2037])
    expect(yrs('만 50세 때는요?')).toEqual([2042])
  })

  it('decades: my 40s / forties / late 30s; KO 40대 / 사십대 / 30대 후반', () => {
    expect(yrs('What will my 40s look like?').slice(0, 3)).toEqual([2032, 2033, 2034])
    expect(yrs('What will my 40s look like?')).toHaveLength(10)
    expect(yrs('my forties')[0]).toBe(2032)
    expect(yrs('40대 운은 어때요?').slice(0, 2)).toEqual([2032, 2033])
    expect(yrs('사십대에는요?')[0]).toBe(2032)
    // 지금 그 나이대(34살)면 올해부터.
    expect(yrs('the rest of my 30s')[0]).toBe(2026)
    expect(yrs('my late 30s')).toEqual([2028, 2029, 2030, 2031])
    expect(yrs('30대 후반')).toEqual([2028, 2029, 2030, 2031])
    expect(yrs('my early 40s')).toEqual([2032, 2033, 2034, 2035])
    // 통째로 지난 나이대는 처음부터.
    expect(yrs('what happened in my 20s')[0]).toBe(2012)
  })

  it('no year: questions without a time, clock times, money, centuries, generations', () => {
    expect(yrs('When will I get married?')).toEqual([])
    expect(yrs('언제 결혼해요?')).toEqual([])
    expect(yrs('Is the meeting at 5 pm a good idea?')).toEqual([])
    expect(yrs('call at 10:30')).toEqual([])
    // 단위 없는 시각 — 맨 'at N' 은 13 이상만 나이(세 살 해의 달 표를 끌어오지 않게).
    expect(yrs('Should I go to the meeting at 3?')).toEqual([])
    expect(yrs('dinner at 7 tonight')).toEqual([])
    expect(yrs('What changes at 13?')).toEqual([2005])
    expect(yrs('What happened when I turned... age 3?')).toEqual([1995])
    expect(yrs('Should I spend $2000 on this?')).toEqual([])
    expect(yrs('I owe 2000 dollars')).toEqual([])
    expect(yrs('2000원 내기')).toEqual([])
    expect(yrs('21세기 이야기')).toEqual([])
    expect(yrs('3세대 가족')).toEqual([])
    // 태어나기 전·100살 넘은 해는 버린다.
    expect(yrs('What about 1985?')).toEqual([])
    expect(yrs('at 120')).toEqual([])
  })

  it('order of mention, no duplicates', () => {
    expect(yrs('at 45, I mean 2037, then 2040')).toEqual([2037, 2040])
  })
})

describe('pickDetailYears', () => {
  // 2026-12-23 기준: 12개월 창은 2027 을 다 든다.
  const opts = { birthYear: BIRTH, currentYear: NOW, isCovered: (y: number) => y === 2027 }

  it('question first; covered years skipped; at most 2', () => {
    expect(pickDetailYears(['What will my 40s look like?'], opts)).toEqual([2032, 2033])
    expect(pickDetailYears(['2027 and 2031?'], opts)).toEqual([2031])
    expect(pickDetailYears(['2019, 2020, 2021'], opts)).toEqual([2019, 2020])
    expect(pickDetailYears(['2019, 2020, 2021'], { ...opts, max: 1 })).toEqual([2019])
  })

  it('falls back to the previous user turn only when the question names no year', () => {
    expect(pickDetailYears(['And the summer?', 'Why was 2019 so hard?'], opts)).toEqual([2019])
    // 이번 질문이 창 안의 해만 짚으면 앞 턴의 해를 끌어오지 않는다.
    expect(pickDetailYears(['What about 2027?', 'Why was 2019 so hard?'], opts)).toEqual([])
    expect(pickDetailYears(['When will I get married?', 'How is work?'], opts)).toEqual([])
    expect(pickDetailYears([], opts)).toEqual([])
  })
})
