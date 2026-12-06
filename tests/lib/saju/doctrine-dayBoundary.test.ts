// tests/lib/saju/doctrine-dayBoundary.test.ts
//
// 일주(日柱) 경계 교리 가드 — **문서와 코드가 조용히 갈라지는 걸 막는다.**
//
// ## 왜 이 파일이 있나
//
// 같은 버그 클래스가 이 레포에서 12번 반복됐다: "A 에서 맞는 규칙을 B 에
// 복붙했는데 B 에선 전제가 깨짐", 그리고 **틀려도 결과가 그럴듯해서** 테스트도
// 사람도 못 본다. 12번 중 하나가 일주 경계였고, 기존 골든
// (`determinism-golden.test.ts`)이 **longitude 인자를 한 번도 넘기지 않아서**
// 4개월간 아무도 몰랐다.
//
// ## 지금 규칙 — 子初換日 (CONVENTIONS.md §1·§4, 2026-12)
//
// 일주는 **평균태양시 23:00**(子時가 시작하는 순간)에 바뀐다. 사주 날짜 = (평균태양시 +
// 60분)의 달력 날짜(`sajuDayOfInstant`)를 JDN 60갑자로 센다. 평균태양시는 시주와 *같은 틀*
// (`meanSolarWallMs` = UT + 경도 × 4분, 보정분은 정수 분 반올림)이라 시와 날의 경계가 갈라지지
// 않는다. 경도가 없으면 존 기준 경도(Asia/Seoul = 126.978, OD-2).
//   골든: 1990-12-31 23:59 KST(평균태양시 23:27) → 日 辛未 · 時 戊子 (다음 날 子時)
//         1991-01-01 00:01 KST(평균태양시 12-31 23:29) → 日 辛未 · 時 戊子 (같은 子時)
//         1990-12-31 23:31 KST(평균태양시 22:59) → 日 庚午 · 時 丁亥
//         1990-12-31 23:32 KST(평균태양시 23:00) → 日 辛未 · 時 戊子
//         1987-07-20 00:15 KDT(평균태양시 07-19 22:43) → 日 己巳 (벽시계만 자정을 넘었다)
//         1995-03-10 23:50 도쿄 경도 139.69(평균태양시 03-11 00:09) → 日 辛丑
// 기대값은 lunar-javascript `EightChar.setSect(1)`(子初換日)과 같다
// (`pillars.externalCrossCheck.test.ts` 가 표본으로 매번 대조).
//
// ## 지난 결정 (기록)
//
// 2026-06-06 에 docs/SOLAR_TIME_CONVENTION.md 가 "보정은 출생 instant 자체를 옮긴다" 로
// 바뀌었고, 코드가 그걸 따르면서 일주가 *평균태양시 자정*(子正)에 바뀌었다 — 子時 한가운데서
// 날이 갈려 1991-01-01 00:01 KST 가 日 庚午(전날)로 나왔다.
// 2026-10 결정: 민용일(입력한 날짜의 시계 자정)로 되돌렸다. 子正 문제는 피했지만 일주(시계 자정)와
// 시주(평균태양시)가 서로 다른 틀을 써서 세 무리가 정통 자평과 어긋났다 — 평균태양시
// 23:00–24:00 출생(다음 날이어야 함, ST-1), 서머타임·마드리드 여름·카슈가르처럼 시계가 자정을
// 넘었지만 평균태양시는 아직 전날인 출생(ST-2), 도쿄·시드니처럼 시계 23:41–24:00 이 이미 평균태양시
// 00:0x 인 출생.
// 2026-11 (OD-1, 엔진 감사 E1): 년·월주·대운수는 생 UT instant 와 절입 instant 비교 — 이 규칙과
// 무관(`solarTermFrame.test.ts`). 만 나이 생일은 민용일(§14).
// 2026-12 (ST-1·ST-2): 子初換日 채택. 일주와 시주가 한 평균태양시 틀을 쓴다. 평균태양시는 UT 에
// 대해 연속이라 자정 서머타임 공백(1961-08-10 00:15 서울, 2018-11-04 00:30 상파울루)도 입력한
// 날짜 그대로다.
//
// 반올림: 보정분은 정수 분이라 경계 분은 반올림된 쪽을 따른다. 서울 23:32 KST 는 정확한
// 평균태양시로 22:59:54 지만 엔진은 23:00(子, 다음 날)으로 본다 — 시주와 같은 규칙(아래 M3 핀).
//
// 부수 효과: 시간 미상 정오 앵커(평균태양시 11:28)는 사주 날짜 한가운데라 일주가 민용일과 같다
// (`birthTimeAnchor.test.ts`). 정오 앵커는 절입일 월주·ASC 중간값 근거로 유지.

import { describe, expect, it } from 'vitest'
import { calculateSajuData } from '@/lib/saju/saju'
import { meanSolarMinuteOfDay, SAJU_DAY_BOUNDARY_LMT_MIN } from '@/lib/saju/timezone'
import { resolveBirthInstant } from '@/lib/datetime/resolveBirthInstant'

// 결정론 고정 — 대운/세운이 "지금"에 의존하므로 시계를 핀으로 박는다.
const NOW = new Date('2026-10-06T00:00:00+09:00')

const SEOUL_LON = 126.978 // 보정 -32분
const BUSAN_LON = 129.075 // 보정 -24분
const INCHEON_LON = 126.705 // 보정 -33분
const TOKYO_LON = 139.69 // 보정 +19분

type Pillars = { day: string; time: string }

function pillars(date: string, time: string, opts: { lon?: number; tz?: string } = {}): Pillars {
  const r = calculateSajuData(
    date,
    time,
    'male',
    'solar',
    opts.tz ?? 'Asia/Seoul',
    false,
    opts.lon,
    NOW
  )
  return {
    day: `${r.dayPillar.heavenlyStem.name}${r.dayPillar.earthlyBranch.name}`,
    time: `${r.timePillar.heavenlyStem.name}${r.timePillar.earthlyBranch.name}`,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 1) 문서화된 골든 — 경도 없는 경로(존 기준 경도 126.978). CONVENTIONS.md §1 과 일치한다.
// ─────────────────────────────────────────────────────────────────────────────

describe('CONVENTIONS.md §1 골든 — 경도 없는 경로', () => {
  it('1990-12-31 23:59 KST → 日 辛未 · 時 戊子 (평균태양시 23:27 — 다음 날 子時)', () => {
    expect(pillars('1990-12-31', '23:59')).toEqual({ day: '辛未', time: '戊子' })
  })

  it('1991-01-01 00:01 KST → 日 辛未 · 時 戊子 (평균태양시 12-31 23:29 — 같은 子時)', () => {
    expect(pillars('1991-01-01', '00:01')).toEqual({ day: '辛未', time: '戊子' })
  })

  it('평균태양시 23:00 을 넘으면 일주가 60갑자 +1 한다 — 시계 자정이 아니라', () => {
    expect(pillars('1990-12-31', '23:31').day).toBe('庚午') // 평균태양시 22:59
    expect(pillars('1990-12-31', '23:32').day).toBe('辛未') // 평균태양시 23:00
    // 시계 자정에서는 바뀌지 않는다 — 23:59 와 00:01 은 같은 子時·같은 날.
    expect(pillars('1990-12-31', '23:59').day).toBe(pillars('1991-01-01', '00:01').day)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 1b) 경계 분의 반올림 (CRITIQUE M3) — 보정분이 정수 분이라 서울 23:32 KST(정확한 평균태양시
//     22:59:54)는 23:00 으로 반올림돼 子·다음 날이다. 시주와 같은 쪽으로 간다. 리팩터가 이
//     쪽을 조용히 뒤집지 못하게 경도 있는 경로·없는 경로 모두 핀으로 박는다.
// ─────────────────────────────────────────────────────────────────────────────

describe('경계 분 — 정수 분 반올림 (CONVENTIONS §1)', () => {
  for (const lon of [SEOUL_LON, undefined]) {
    it(`서울 1990-12-31 23:31 → 庚午/丁亥, 23:32 → 辛未/戊子 (lon ${lon})`, () => {
      expect(pillars('1990-12-31', '23:31', { lon })).toEqual({ day: '庚午', time: '丁亥' })
      expect(pillars('1990-12-31', '23:32', { lon })).toEqual({ day: '辛未', time: '戊子' })
    })
  }
})

// ─────────────────────────────────────────────────────────────────────────────
// 2) 경도 있는 경로 — **기존 골든이 덮지 않던 구멍.** 날 경계는 평균태양시 23:00 이라 경도에
//    따라 시계 시각이 달라진다. 서울 기본 경도 = 존 기준 경도라 경도 유무는 같은 답이다.
// ─────────────────────────────────────────────────────────────────────────────

describe('일주 경계 = 평균태양시 23:00 — 경도 경로 (子初換日)', () => {
  it('문서 골든이 경도 경로에서도 성립한다', () => {
    const noLon = pillars('1991-01-01', '00:01')
    const withLon = pillars('1991-01-01', '00:01', { lon: SEOUL_LON })
    expect(noLon).toEqual({ day: '辛未', time: '戊子' })
    // 2026-06 버그: 경도를 넘기면 子正(평균태양시 자정) 기준이라 여기가 日 庚午(전날)였다.
    expect(withLon.day).toBe('辛未')
    expect(withLon.day).toBe(noLon.day)
  })

  it('서울: 자정 직후는 이미 그날 子時 — 당일 일주 (평균태양시 전날 23:28~)', () => {
    for (const t of ['00:00', '00:01', '00:31', '00:32', '01:00']) {
      expect(pillars('1991-02-03', t, { lon: SEOUL_LON }).day, t).toBe('甲辰')
    }
  })

  it('자정 직후 한 시간 — 서울·부산·인천 모두 평균태양시 23:00 이후라 경도 유무가 같다', () => {
    const widthOf = (lon: number) => {
      let n = 0
      for (let m = 0; m < 60; m++) {
        const t = `00:${String(m).padStart(2, '0')}`
        if (pillars('1991-02-03', t, { lon }).day !== pillars('1991-02-03', t).day) n++
      }
      return n
    }
    // 2026-06 버그(子正 기준): 서울 32 · 부산 24 · 인천 33 분이 전날로 밀렸다.
    expect(widthOf(SEOUL_LON)).toBe(0)
    expect(widthOf(BUSAN_LON)).toBe(0)
    expect(widthOf(INCHEON_LON)).toBe(0)
  })

  it('표준자오선 동쪽(보정 +19분) — 도쿄는 시계 22:41(평균태양시 23:00)부터 다음 날', () => {
    const t = { tz: 'Asia/Tokyo', lon: TOKYO_LON }
    expect(pillars('1991-02-02', '22:40', t).day).toBe('癸卯')
    for (const time of ['22:41', '23:40', '23:41', '23:59']) {
      expect(pillars('1991-02-02', time, t).day, time).toBe('甲辰')
    }
    // 경도 없음 = 존 기준 경도(139.74, 보정 +19분) — 같은 경계.
    expect(pillars('1991-02-02', '22:40', { tz: 'Asia/Tokyo' }).day).toBe('癸卯')
    expect(pillars('1991-02-02', '23:59', { tz: 'Asia/Tokyo' }).day).toBe('甲辰')
  })

  it('하루 전체에서 경도 유무가 일주를 바꾸지 않는다 (전수)', () => {
    for (let h = 0; h < 24; h++) {
      for (const m of [0, 15, 31, 32, 45, 59]) {
        const t = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
        expect(pillars('1991-02-03', t, { lon: SEOUL_LON }).day, t).toBe(
          pillars('1991-02-03', t).day
        )
      }
    }
  })

  it('년·월주는 생 UT instant 로 판정한다 — 절입은 하나의 천문 사건 (OD-1)', () => {
    // 1988-07-07 은 소서(未월 절입 06:33 KST = 1988-07-06 21:33Z)일. 그날은 KDT(UTC+10).
    // 자정(= 07-06 14:00Z)은 절입 전(戊午월), 정오는 절입 후(己未월) — 경도 보정과 무관.
    const month = (time: string, lon?: number) => {
      const r = calculateSajuData(
        '1988-07-07',
        time,
        'male',
        'solar',
        'Asia/Seoul',
        false,
        lon,
        NOW
      )
      return `${r.monthPillar.heavenlyStem.name}${r.monthPillar.earthlyBranch.name}`
    }
    expect(month('12:00', SEOUL_LON)).toBe('己未')
    expect(month('00:00', SEOUL_LON)).toBe('戊午')
    // 절입 전후 전 분: 진경도 보정(−32분)은 월주를 옮기지 않는다 — 경도 유무가 같다.
    for (let m = 6 * 60; m <= 9 * 60; m++) {
      const t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
      expect(month(t, SEOUL_LON), t).toBe(month(t))
    }
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 2b) 일주 = 출생지 평균태양시 + 60분의 날짜 JDN — KST 자정이 아니다 (CONVENTIONS §4, F6).
//     기대값은 엔진이 아니라 손으로 구한 사주 날짜 → 그레고리력 JDN → 60갑자
//     (2000-01-01 = 戊午) 독립 계산.
// ─────────────────────────────────────────────────────────────────────────────

const STEM_CHARS = '甲乙丙丁戊己庚辛壬癸'
const BRANCH_CHARS = '子丑寅卯辰巳午未申酉戌亥'

function jdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12)
  const yy = y + 4800 - a
  const mm = m + 12 * a - 3
  return (
    d +
    Math.floor((153 * mm + 2) / 5) +
    365 * yy +
    Math.floor(yy / 4) -
    Math.floor(yy / 100) +
    Math.floor(yy / 400) -
    32045
  )
}

/** 그레고리력 날짜의 일주 — 2000-01-01 = 戊午(60갑자 54번째) 기준. */
function datePillar(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const idx = (((jdn(y, m, d) - jdn(2000, 1, 1) + 54) % 60) + 60) % 60
  return `${STEM_CHARS[idx % 10]}${BRANCH_CHARS[idx % 12]}`
}

describe('일주 = 출생지 평균태양시 + 60분의 날짜 (KST 아님, CONVENTIONS §4)', () => {
  it('독립 JDN 앵커 확인 — 1991-01-01 = 辛未, 1990-12-31 = 庚午', () => {
    expect(datePillar('1991-01-01')).toBe('辛未')
    expect(datePillar('1990-12-31')).toBe('庚午')
  })

  it('LA 1990-06-15 14:30 → 辛亥 (LA 날짜) — KST 날짜(06-16)의 壬子 가 아니다', () => {
    const p = pillars('1990-06-15', '14:30', { tz: 'America/Los_Angeles' })
    expect(p.day).toBe('辛亥')
    expect(p.day).toBe(datePillar('1990-06-15'))
    expect(p.day).not.toBe(datePillar('1990-06-16'))
  })

  it.each([
    // 도쿄 23:50 (보정 +19분) = 평균태양시 다음 날 00:09 → 다음 날.
    { tz: 'Asia/Tokyo', date: '1995-03-10', time: '23:50', lon: 139.69, sajuDate: '1995-03-11' },
    { tz: 'Asia/Tokyo', date: '2010-12-31', time: '23:50', lon: undefined, sajuDate: '2011-01-01' },
    // LA 22:00 PDT·PST (보정 −53·+7분) = 평균태양시 21:07·22:07 → 같은 날. KST 로는 다음날 오후.
    {
      tz: 'America/Los_Angeles',
      date: '1990-06-15',
      time: '22:00',
      lon: -118.24,
      sajuDate: '1990-06-15',
    },
    {
      tz: 'America/Los_Angeles',
      date: '2003-11-30',
      time: '22:00',
      lon: undefined,
      sajuDate: '2003-11-30',
    },
  ])(
    '$tz $date $time (lon $lon) → 사주 날짜 $sajuDate 의 JDN',
    ({ tz, date, time, lon, sajuDate }) => {
      expect(pillars(date, time, { tz, lon }).day).toBe(datePillar(sajuDate))
    }
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// 2c) 이름 붙은 경계 케이스 (PLAN R-8) — 서머타임 공백·겹침, 표준자오선에서 먼 존, 서머타임으로
//     시계만 자정을 넘은 출생. 기대값 = lunar-javascript sect 1(子初換日)에 평균태양시를 넣은 값.
// ─────────────────────────────────────────────────────────────────────────────

describe('이름 붙은 경계 케이스 — 子初換日 (R-8)', () => {
  it.each([
    // 1961-08-10 00:00 KMT(+8:30)→KST(+9:00) 공백. 00:15 는 없는 벽시계 → 직전 offset(RFC 5545).
    // 평균태양시 08-09 23:43 → 사주 날짜 08-10 (입력한 날짜 그대로).
    {
      name: 'R_gap_1961 서울',
      date: '1961-08-10',
      time: '00:15',
      tz: 'Asia/Seoul',
      lon: 126.978,
      day: '乙亥',
      hour: '丙子',
    },
    // 2018-11-04 00:00 상파울루 서머타임 시작 공백. 평균태양시 00:23 → 11-04.
    {
      name: 'R_gap_sp_2018 상파울루',
      date: '2018-11-04',
      time: '00:30',
      tz: 'America/Sao_Paulo',
      lon: -46.63,
      day: '庚子',
      hour: '丙子',
    },
    // 2015-11-01 01:30 뉴욕 겹침 → 첫 번째(EDT) instant. 평균태양시 00:34 → 같은 날.
    {
      name: 'R_overlap_ny_2015 뉴욕',
      date: '2015-11-01',
      time: '01:30',
      tz: 'America/New_York',
      lon: -74.006,
      day: '辛巳',
      hour: '戊子',
    },
    // 카슈가르(베이징 시간, 보정 −176분): 시계 01:30 = 평균태양시 전날 22:34 → 전날.
    {
      name: 'R_kashgar 2010',
      date: '2010-03-01',
      time: '01:30',
      tz: 'Asia/Shanghai',
      lon: 75.99,
      day: '己酉',
      hour: '乙亥',
    },
    // 중국 서머타임 1988(UTC+9): 시계 01:50 = 평균태양시 전날 21:54 → 전날 亥時.
    {
      name: 'R_kashgar 중국 서머타임 1988',
      date: '1988-07-01',
      time: '01:50',
      tz: 'Asia/Shanghai',
      lon: 75.99,
      day: '丙辰',
      hour: '己亥',
    },
    // 마드리드 여름(CEST, 보정 −135분): 00:40 = 평균태양시 전날 22:25 → 전날 亥時.
    {
      name: 'R_madrid CEST 00:40',
      date: '2015-07-10',
      time: '00:40',
      tz: 'Europe/Madrid',
      lon: -3.7,
      day: '丙戌',
      hour: '己亥',
    },
    // 01:30 = 평균태양시 전날 23:15 → 子初換日이라 07-10 子時.
    {
      name: 'R_madrid CEST 01:30',
      date: '2015-07-10',
      time: '01:30',
      tz: 'Europe/Madrid',
      lon: -3.7,
      day: '丁亥',
      hour: '庚子',
    },
    // KDT(UTC+10, 보정 −92분): 00:15 = 평균태양시 07-19 22:43 → 전날(#1704 의 민용일은 庚午).
    {
      name: 'R_kdt 1987',
      date: '1987-07-20',
      time: '00:15',
      tz: 'Asia/Seoul',
      lon: 126.978,
      day: '己巳',
      hour: '乙亥',
    },
  ])('$name $date $time $tz → 日 $day · 時 $hour', ({ date, time, tz, lon, day, hour }) => {
    expect(pillars(date, time, { tz, lon })).toEqual({ day, time: hour })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// 2d) 속성 — 하루를 분 단위로 쓸 때 일주는 meanSolarMinuteOfDay 가 1380(23:00)을 지나는 그
//     분에서만, 정확히 한 번 바뀐다. 표준자오선에서 먼 서쪽(카슈가르·마드리드)·가까운 곳(서울)·
//     동쪽(도쿄·시드니). 전환 없는 날(서머타임 공백·겹침 없음)을 고른다.
// ─────────────────────────────────────────────────────────────────────────────

describe('속성: 일주는 평균태양시 23:00 을 지날 때만 바뀐다 (분 단위 전수)', () => {
  const PLACES = [
    { name: '카슈가르(베이징 시간)', tz: 'Asia/Shanghai', lon: 75.99 },
    { name: '마드리드', tz: 'Europe/Madrid', lon: -3.7 },
    { name: '서울', tz: 'Asia/Seoul', lon: 126.978 },
    { name: '도쿄', tz: 'Asia/Tokyo', lon: 139.65 },
    { name: '시드니', tz: 'Australia/Sydney', lon: 151.21 },
  ]
  const DAY = '2026-07-15'
  for (const p of PLACES) {
    it(`${p.name} ${DAY}`, () => {
      const [y, mo, d] = DAY.split('-').map(Number)
      let prevDay: string | null = null
      let prevMin: number | null = null
      const changes: number[] = []
      for (let k = 0; k < 1440; k++) {
        const hh = String(Math.floor(k / 60)).padStart(2, '0')
        const mm = String(k % 60).padStart(2, '0')
        const day = pillars(DAY, `${hh}:${mm}`, { tz: p.tz, lon: p.lon }).day
        const inst = resolveBirthInstant(
          { year: y, month: mo, day: d, hour: Math.floor(k / 60), minute: k % 60 },
          p.tz
        ).utc
        const msm = meanSolarMinuteOfDay(inst, p.lon, p.tz)
        if (prevDay !== null && prevMin !== null) {
          const crossed = prevMin < SAJU_DAY_BOUNDARY_LMT_MIN && msm >= SAJU_DAY_BOUNDARY_LMT_MIN
          expect(day !== prevDay, `${p.name} ${hh}:${mm} msm ${prevMin}→${msm}`).toBe(crossed)
          if (day !== prevDay) changes.push(k)
        }
        prevDay = day
        prevMin = msm
      }
      // 시계 하루(24시간)에 평균태양시 23:00 은 꼭 한 번 — 시계 자정(k=0)에서 바뀌는 곳은 없다.
      expect(changes, p.name).toHaveLength(1)
    })
  }
})

// ─────────────────────────────────────────────────────────────────────────────
// 3) 경도 경로의 결정론 — 교리와 무관하게 항상 참이어야 한다.
// ─────────────────────────────────────────────────────────────────────────────

describe('경도 경로 결정론 (교리와 무관)', () => {
  it('같은 입력은 항상 같은 네 기둥을 준다', () => {
    const a = calculateSajuData(
      '1991-02-03',
      '00:35',
      'female',
      'solar',
      'Asia/Seoul',
      false,
      SEOUL_LON,
      NOW
    )
    const b = calculateSajuData(
      '1991-02-03',
      '00:35',
      'female',
      'solar',
      'Asia/Seoul',
      false,
      SEOUL_LON,
      NOW
    )
    for (const k of ['yearPillar', 'monthPillar', 'dayPillar', 'timePillar'] as const) {
      expect(a[k].heavenlyStem.name).toBe(b[k].heavenlyStem.name)
      expect(a[k].earthlyBranch.name).toBe(b[k].earthlyBranch.name)
    }
    expect(a.daeWoon.startAge).toBe(b.daeWoon.startAge)
  })

  it('시주는 경도 보정된 시진 경계를 따른다 — 이건 양쪽 교리가 합의한 부분', () => {
    // CONVENTIONS.md §1: 시주 = 평균태양시(UT + 경도 × 4분), 子 = 23:00–01:00 평균태양시.
    // 서울(126.978°E) 보정 -32분이면 시계 23:32 부터 子時.
    expect(pillars('1991-02-02', '23:31', { lon: SEOUL_LON }).time).toMatch(/亥$/)
    expect(pillars('1991-02-02', '23:32', { lon: SEOUL_LON }).time).toMatch(/子$/)
  })

  it('경도 없으면 존 기준 경도(Asia/Seoul = 126.978, OD-2) — 子時 = 23:32~, 경도 경로와 같다', () => {
    // 옛 '한국 LMT +30분' 표(23:30~)는 엔진 감사 E8(F7)에서 지웠다.
    expect(pillars('1991-02-02', '23:31').time).toMatch(/亥$/)
    expect(pillars('1991-02-02', '23:32').time).toMatch(/子$/)
    for (const t of ['23:31', '23:32']) {
      expect(pillars('1991-02-02', t)).toEqual(pillars('1991-02-02', t, { lon: SEOUL_LON }))
    }
  })
})
