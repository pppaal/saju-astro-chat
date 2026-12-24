/** "AI 팀" 화면의 말 — 못 읽은 숫자, "약", 장담하지 않기, 쓰지 않는 말. */
import { describe, expect, it } from 'vitest'
import {
  CHECK_LABEL,
  countingWords,
  HOW_WE_COUNT,
  NOT_READ,
  NOTHING_YET,
  NOTHING_YET_MORE,
  NUMBER_LABEL,
  ONLY_LOOKS,
  peopleText,
  periodText,
  SIDE_BY_SIDE,
  stateWords,
} from '@/lib/team/words'
import { TEAM_NUMBERS } from '@/lib/team/numbers'
import { TEAM_CHECKS, type TeamState } from '@/lib/team/state'

const count = { yesterday: 0, last7: 1, last28: 1234 }

const state = (over: Partial<TeamState> = {}): TeamState => ({
  state: 'working',
  reasons: [],
  notChecked: [],
  unsure: [],
  quiet: null,
  ...over,
})

describe('peopleText', () => {
  it('"약" only where one person can count twice, and never before a zero', () => {
    expect(peopleText('visitors', count, 'last28')).toBe('약 1,234명')
    expect(peopleText('results', count, 'last7')).toBe('약 1명')
    expect(peopleText('visitors', count, 'yesterday')).toBe('0명')
    for (const which of ['signups', 'checkouts', 'buyers'] as const) {
      expect(peopleText(which, count, 'last28')).toBe('1,234명')
    }
  })

  it('an unread number says so and is never shown as 0', () => {
    for (const which of TEAM_NUMBERS) {
      expect(peopleText(which, null, 'last7')).toBe(NOT_READ)
    }
    expect(NOT_READ).not.toMatch(/\d/)
  })
})

describe('periodText', () => {
  it('names the day and says that the longer times include today', () => {
    expect(periodText('yesterday', '2027-01-09')).toBe('어제 하루 (1월 9일)')
    expect(periodText('last7', '2027-01-09')).toBe('오늘까지 7일')
    expect(periodText('last28', '2027-01-09')).toBe('오늘까지 28일')
  })
})

describe('stateWords', () => {
  it('says "잘 돌아가요" only when every check ran and was good', () => {
    expect(stateWords(state()).title).toBe('잘 돌아가요.')
    const open: Partial<TeamState>[] = [
      ...TEAM_CHECKS.map((c) => ({ notChecked: [c] })),
      ...TEAM_CHECKS.map((c) => ({ unsure: [c] })),
    ]
    for (const over of open) {
      const words = stateWords(state(over))
      expect(words.title).toBe('고장 신호는 없어요.')
      expect(words.lines.at(-1)).toContain('고장이 하나도 없다는 뜻은 아니에요.')
      expect(JSON.stringify(words)).not.toMatch(/잘 돌아가|모두 확인|정상|문제없/)
    }
  })

  it('lists what is not checked yet by name', () => {
    expect(stateWords(state({ notChecked: [...TEAM_CHECKS] })).notChecked).toEqual(
      TEAM_CHECKS.map((c) => CHECK_LABEL[c])
    )
  })

  it('few visitors and no result: a sentence under the same title', () => {
    for (const quiet of ['too_few', 'new_counts'] as const) {
      const words = stateWords(state({ notChecked: [...TEAM_CHECKS], quiet }))
      expect(words.title).toBe('고장 신호는 없어요.')
      expect(words.lines[0]).toContain('알 수 없어요')
    }
  })

  it('a day without a single visitor is said first, never "no sign of a fault"', () => {
    const words = stateWords(state({ notChecked: [...TEAM_CHECKS], quiet: 'nobody_came' }))
    expect(words.title).toBe('어제는 온 사람이 없어요.')
    expect(words.lines[0]).toBe('사이트가 열리는지 직접 한번 봐 주세요.')
    expect(JSON.stringify(words)).not.toMatch(/고장 신호는 없|잘 돌아가/)
    // 다 확인한 날에도 그 말은 남는다.
    expect(stateWords(state({ quiet: 'nobody_came' })).lines.join(' ')).toContain(
      '어제는 온 사람이 없어요. 사이트가 열리는지 직접 한번 봐 주세요.'
    )
  })

  it('broken and cannot see say why, once each', () => {
    const broken = stateWords(state({ state: 'broken', reasons: ['no_result_all_day'] }))
    expect(broken.title).toBe('고장이 있어요.')
    expect(broken.lines).toHaveLength(1)
    const blind = stateWords(
      state({ state: 'cannot_see', reasons: ['storage_unknown'], unsure: ['storage'] })
    )
    expect(blind.title).toBe('지금은 알 수 없어요.')
    expect(blind.lines).toHaveLength(2)
  })
})

describe('countingWords — since when the numbers are right', () => {
  it('names the first day and today, until 28 whole days are there', () => {
    expect(countingWords({ since: '2026-12-26', days: 3 })).toEqual([
      '12월 26일부터 새로 세고 있어요. 그 전 날은 온 사람, 무료 결과, 결제 창 숫자가 실제와 다를 수 있어요.',
      '어느 단계가 약한지는 아직 말할 수 없어요. 바르게 센 날이 28일은 쌓여야 해요. 오늘이 3일째예요.',
    ])
    expect(countingWords({ since: '2026-12-26', days: 28 })).toHaveLength(2)
    expect(countingWords({ since: '2026-12-26', days: 29 })).toEqual([])
  })

  it('first day not known yet: no invented date', () => {
    const text = countingWords(null).join(' ')
    expect(text).toContain('실제와 다를 수 있어요')
    expect(text).not.toMatch(/\d월|일째/)
  })
})

describe('how we count', () => {
  const lineWith = (word: string) => HOW_WE_COUNT.filter((line) => line.includes(word)).join(' ')

  it('robots, admins and own devices: only for the three numbers where it is true', () => {
    const line = lineWith('로그인한 관리자')
    for (const name of ['온 사람', '무료 결과', '결제 창']) expect(line).toContain(name)
    expect(line).not.toMatch(/가입|산 사람/)
    expect(line).toContain('이 규칙이 생기기 전 날에는')
  })

  it('sign-ups and buyers: says that the admin and his tests are in them', () => {
    expect(lineWith('시험으로')).toContain(
      '가입한 사람과 산 사람에는 관리자가 시험으로 한 것도 들어가요.'
    )
  })

  it('"약" goes both ways: one person twice, two people as one', () => {
    expect(lineWith("'약'")).toMatch(/두 번 .*한 명으로/)
  })

  it('names the first day of every number that began in December', () => {
    expect(lineWith('12월 10일')).toMatch(/결제 창과 궁합은 12월 10일.*캘린더와 2027은 12월 18일/)
  })
})

describe('the words of the page', () => {
  it('no percent, no "so many left", no promise', () => {
    const everything = [
      ONLY_LOOKS,
      SIDE_BY_SIDE,
      ...countingWords(null),
      ...countingWords({ since: '2026-12-26', days: 1 }),
      NOTHING_YET,
      NOTHING_YET_MORE,
      ...HOW_WE_COUNT,
      ...Object.values(NUMBER_LABEL),
    ].join('\n')
    expect(everything).not.toMatch(/%|퍼센트|떠났|나갔|이탈|전환|줄었|팔려요/)
    expect(ONLY_LOOKS).toContain('아무것도 바꾸지 않아요')
  })
})
