/** "AI 팀" 화면의 말 — 못 읽은 숫자, "약", 장담하지 않기, 쓰지 않는 말. */
import { describe, expect, it } from 'vitest'
import {
  CHECK_LABEL,
  HOW_WE_COUNT,
  NEEDS_28_DAYS,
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

  it('a quiet day is a sentence under the same title', () => {
    const over = { notChecked: [...TEAM_CHECKS] }
    expect(stateWords(state({ ...over, quiet: 'nobody_came' })).lines[0]).toBe(
      '어제는 온 사람이 없어요.'
    )
    expect(stateWords(state({ ...over, quiet: 'too_few' })).lines[0]).toContain('알 수 없어요')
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

describe('the words of the page', () => {
  it('no percent, no "so many left", no promise', () => {
    const everything = [
      ONLY_LOOKS,
      SIDE_BY_SIDE,
      NEEDS_28_DAYS,
      NOTHING_YET,
      NOTHING_YET_MORE,
      ...HOW_WE_COUNT,
      ...Object.values(NUMBER_LABEL),
    ].join('\n')
    expect(everything).not.toMatch(/%|퍼센트|떠났|나갔|이탈|전환|줄었|팔려요/)
    expect(ONLY_LOOKS).toContain('아무것도 바꾸지 않아요')
    expect(NEEDS_28_DAYS).toContain('28일')
  })
})
