/**
 * 매일 운세 푸시의 본명 일주 = 차트(calculateSajuData)의 일주 (CRITIQUE H2).
 *
 * 푸시는 예전에 생년월일 문자열만으로 민용일 일주를 따로 셌다. 일주의 날 경계가 차트와
 * 갈리는 출생(자시 23:00~24:00 평균태양시, 서머타임으로 벽시계가 자정을 넘긴 출생)에서
 * 푸시가 차트와 다른 일간으로 십신·충합을 말했다. 이제 pushNatalDayPillar 가 차트와 같은
 * 함수를 부르므로, 아래 패리티는 子初換日 전후 모두 성립해야 한다.
 *
 * 마지막 describe 는 子初換日(계획 6단계)이 들어온 뒤의 값을 고정한다 — 그 전에는 빨강
 * (예상: 6단계에서 초록, 재고정 없이).
 */
import { describe, it, expect } from 'vitest'
import { pushNatalDayPillar, buildDailyFortuneMessage } from '@/lib/push/dailyFortuneMessage'
import { calculateSajuData } from '@/lib/saju/saju'
import { collectSajuFacts } from '@/lib/destiny/sajuFacts'
import { profileToCalendarBirth } from '@/lib/calendar-engine/profileBirth'

const NOW = new Date('2026-12-06T00:00:00.000Z')

interface Case {
  label: string
  birthDate: string
  birthTime: string | null
  birthTimeUnknown: boolean | null
  longitude: number | null
  latitude: number | null
  tzId: string
}

const SEOUL = { latitude: 37.5665, longitude: 126.978, tzId: 'Asia/Seoul' }

const CASES: Case[] = [
  {
    label: 'Seoul 1990-12-31 23:59 (late 子)',
    birthDate: '1990-12-31',
    birthTime: '23:59',
    birthTimeUnknown: false,
    ...SEOUL,
  },
  {
    label: 'Seoul KDT 1987-07-20 00:15 (clock past midnight, LMT still the 19th)',
    birthDate: '1987-07-20',
    birthTime: '00:15',
    birthTimeUnknown: false,
    ...SEOUL,
  },
  {
    label: 'Seoul 1995-02-09 14:30 (ordinary)',
    birthDate: '1995-02-09',
    birthTime: '14:30',
    birthTimeUnknown: false,
    ...SEOUL,
  },
  {
    label: 'Seoul, no longitude 1990-12-31 23:59 (zone reference point)',
    birthDate: '1990-12-31',
    birthTime: '23:59',
    birthTimeUnknown: false,
    latitude: null,
    longitude: null,
    tzId: 'Asia/Seoul',
  },
  {
    label: 'time unknown (flag) — noon anchor, civil day',
    birthDate: '1990-12-31',
    birthTime: '23:59',
    birthTimeUnknown: true,
    ...SEOUL,
  },
]

function chartDay(c: Case) {
  const r = calculateSajuData(
    c.birthDate,
    c.birthTimeUnknown ? '' : (c.birthTime ?? ''),
    'male',
    'solar',
    c.tzId,
    false,
    c.longitude ?? undefined,
    NOW,
    { timeUnknown: c.birthTimeUnknown === true }
  )
  return { stem: r.dayPillar.heavenlyStem.name, branch: r.dayPillar.earthlyBranch.name }
}

describe('daily fortune push — natal day pillar = chart day pillar (H2)', () => {
  it.each(CASES)('$label', (c) => {
    expect(pushNatalDayPillar(c, NOW)).toEqual(chartDay(c))
  })

  it('no birth date → null (generic line)', () => {
    expect(pushNatalDayPillar({ birthDate: null }, NOW)).toBeNull()
    expect(pushNatalDayPillar({ birthDate: 'not-a-date' }, NOW)).toBeNull()
  })

  it('a profile with only a birth date keeps the civil-day pillar (unchanged behaviour)', () => {
    const viaPush = pushNatalDayPillar({ birthDate: '1995-02-09' }, NOW)
    const civil = chartDay({
      label: '',
      birthDate: '1995-02-09',
      birthTime: null,
      birthTimeUnknown: true,
      latitude: null,
      longitude: null,
      tzId: 'Asia/Seoul',
    })
    expect(viaPush).toEqual(civil)
  })

  it('the message reads the same day master as the chart (deterministic)', () => {
    const c = CASES[0]
    const date = new Date(Date.UTC(2026, 11, 6))
    const a = buildDailyFortuneMessage({ ...c, date, locale: 'ko' })
    const b = buildDailyFortuneMessage({ ...c, date, locale: 'ko' })
    expect(a).toEqual(b)
    expect(a.body.length).toBeGreaterThan(0)
  })
})

// 子初換日 + 같은 평균태양시 틀의 날 경계(계획 §4 ST-1·ST-2). 6단계 전에는 빨강.
describe('daily fortune push — 子初換日 day pillar (red until PLAN step 6)', () => {
  it('Seoul 1990-12-31 23:59 → 辛未 (next day; civil day would be 庚午)', () => {
    expect(pushNatalDayPillar(CASES[0], NOW)).toEqual({ stem: '辛', branch: '未' })
  })
  it('Seoul KDT 1987-07-20 00:15 → 己巳 (LMT still 1987-07-19)', () => {
    expect(pushNatalDayPillar(CASES[1], NOW)).toEqual({ stem: '己', branch: '巳' })
  })
})

// 시각이나 도시를 모르는 계정(NULL) — 아침 알림과 그 알림이 여는 달력이 같은 일주를 본다.
describe('daily fortune push — same day pillar as the calendar for accounts without a time or a city', () => {
  const base = { birthDate: '1990-12-31', gender: 'female' }
  const noCity = { latitude: null, longitude: null }
  it.each([
    { label: 'no time', birthTime: null, birthTimeUnknown: true, ...SEOUL },
    { label: 'no time, no flag', birthTime: null, birthTimeUnknown: null, ...SEOUL },
    { label: 'no city', birthTime: '23:59', birthTimeUnknown: false, ...SEOUL, ...noCity },
    { label: 'neither', birthTime: null, birthTimeUnknown: true, ...SEOUL, ...noCity },
    {
      label: 'no city, New York late evening',
      birthTime: '23:40',
      birthTimeUnknown: false,
      ...noCity,
      tzId: 'America/New_York',
    },
  ])('$label', ({ label: _label, ...over }) => {
    const row = { ...base, ...over }
    const b = profileToCalendarBirth(row)
    if (!b) throw new Error('the calendar would ask this person again')
    const { day } = collectSajuFacts({ ...b, timezone: b.timeZone, now: NOW })._raw.pillars
    expect(pushNatalDayPillar(row, NOW)).toEqual({
      stem: day.heavenlyStem.name,
      branch: day.earthlyBranch.name,
    })
  })
})
