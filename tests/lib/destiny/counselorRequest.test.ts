// tests/lib/destiny/counselorRequest.test.ts
import '../../helpers/rulesForm'
import { describe, it, expect, vi } from 'vitest'

// 로케일 스위치를 켠 상태(KO_ENABLED=true)로 돈다 — 이 파일은 한국어 서빙 경로를 검증하므로
// 재활성화 회귀 테스트로 남긴다(owner decision 20). 영어 전용 기본 동작은 tests/i18n/enOnly.*.test.ts · tests/proxy.enOnly.test.ts.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})
import {
  buildAgeLine,
  buildNextDaysLine,
  resolveCounselorLang,
  resolveUserTz,
  switchedSources,
} from '@/lib/destiny/counselorRequest'

// resolveCounselorLang 는 NextRequest.cookies 의 get() 만 쓴다 — 최소 stub.
function reqWithLocale(locale?: string) {
  return {
    cookies: {
      get: (name: string) =>
        name === 'locale' && locale !== undefined ? { name, value: locale } : undefined,
    },
  } as unknown as Parameters<typeof resolveCounselorLang>[1]
}

describe('resolveCounselorLang — 단일 출처 언어 도출', () => {
  it('body.lang 명시가 최우선 (쿠키 무시)', () => {
    expect(resolveCounselorLang({ lang: 'en' }, reqWithLocale('ko'))).toBe('en')
    expect(resolveCounselorLang({ lang: 'ko' }, reqWithLocale('en'))).toBe('ko')
  })

  it('body.lang 없으면 locale 쿠키 폴백', () => {
    expect(resolveCounselorLang({}, reqWithLocale('en'))).toBe('en')
    expect(resolveCounselorLang({}, reqWithLocale('ko'))).toBe('ko')
  })

  it('body.lang 도 쿠키도 없으면 ko', () => {
    expect(resolveCounselorLang({}, reqWithLocale(undefined))).toBe('ko')
    expect(resolveCounselorLang(null, reqWithLocale(undefined))).toBe('ko')
  })

  it('잘못된 body.lang 은 무시하고 쿠키/ko 로 폴백', () => {
    expect(resolveCounselorLang({ lang: 'fr' }, reqWithLocale('en'))).toBe('en')
    expect(resolveCounselorLang({ lang: 123 }, reqWithLocale(undefined))).toBe('ko')
  })

  it('realtime·warm 이 같은 입력에 같은 결과 — 캐시 키 드리프트 방지', () => {
    // 쿠키-EN 사용자가 body.lang 을 안 실어도 양쪽이 동일하게 en 으로 도출해야
    // warm/realtime 캐시 키가 일치한다(예전 warm 의 body-only 버그 회귀 가드).
    const body = { userTimezone: 'Asia/Seoul' }
    const req = reqWithLocale('en')
    expect(resolveCounselorLang(body, req)).toBe(resolveCounselorLang(body, req))
    expect(resolveCounselorLang(body, req)).toBe('en')
  })
})

describe('resolveUserTz — userTimezone > 출생 tz(명시 → 좌표) > 기준 존', () => {
  it('userTimezone 우선', () => {
    expect(resolveUserTz({ userTimezone: 'America/New_York', timezone: 'Asia/Seoul' })).toBe(
      'America/New_York'
    )
  })
  it('userTimezone 없으면 timezone', () => {
    expect(resolveUserTz({ timezone: 'Europe/Paris' })).toBe('Europe/Paris')
  })
  it('둘 다 없으면 기준 존(서울)', () => {
    expect(resolveUserTz({})).toBe('Asia/Seoul')
  })
  it('tz 없이 출생 좌표만 → 그 좌표의 tz (뉴욕 출생이 서울 날짜를 받지 않게)', () => {
    expect(resolveUserTz({ latitude: 40.7128, longitude: -74.006 })).toBe('America/New_York')
  })
  it('출생지 미상이면 좌표는 폴백이라 쓰지 않는다', () => {
    expect(resolveUserTz({ latitude: 40.7128, longitude: -74.006, birthCityUnknown: true })).toBe(
      'Asia/Seoul'
    )
  })
  it('잘못된 userTimezone 은 건너뛴다', () => {
    expect(resolveUserTz({ userTimezone: 'Not/A_Zone', timezone: 'Europe/Paris' })).toBe(
      'Europe/Paris'
    )
  })
})

describe('buildNextDaysLine — today and the seven days after it, ready to copy', () => {
  it('names weekday and date; across New Year the year is written out, and what "next year" will mean', () => {
    expect(buildNextDaysLine('2026-12-26', 'en')).toBe(
      '[The next seven days] today Saturday, December 26 · tomorrow Sunday, December 27 · next week: Monday, December 28 · Tuesday, December 29 · Wednesday, December 30 · Thursday, December 31 · Friday, January 1, 2027 · Saturday, January 2, 2027. "Next year" is 2027 if they say it before January 1, and 2028 from then on\n\n'
    )
    expect(buildNextDaysLine('2026-12-26', 'ko')).toBe(
      "[다가올 7일] 오늘 12월 26일 토요일 · 내일 12월 27일 일요일 · 다음 주: 12월 28일 월요일 · 12월 29일 화요일 · 12월 30일 수요일 · 12월 31일 목요일 · 2027년 1월 1일 금요일 · 2027년 1월 2일 토요일. '내년'은 올해 안에 말하면 2027년, 1월 1일부터 말하면 2028년. 다가오는 설날은 2027년 2월 7일 일요일\n\n"
    )
  })
  it('in Korean, the next Seollal or Chuseok within about ten weeks; never in English', () => {
    const feast = (today: string) =>
      /다가오는 (.+)\n\n$/.exec(buildNextDaysLine(today, 'ko'))?.[1] ?? ''
    expect(feast('2027-02-07')).toBe('설날은 2월 7일 일요일')
    expect(feast('2027-02-08')).toBe('')
    expect(feast('2027-07-01')).toBe('')
    expect(feast('2027-08-01')).toBe('추석은 9월 15일 수요일')
    expect(feast('2027-11-20')).toBe('설날은 2028년 1월 27일 목요일')
    expect(buildNextDaysLine('2027-02-01', 'en')).not.toMatch(/Seollal|Chuseok|[가-힣]/)
  })
  it('says where next week begins: on a Saturday "this Wednesday" was a day already gone', () => {
    // On a Monday the next one is a week away; on a Sunday English says no word, Korean does.
    expect(buildNextDaysLine('2027-03-01', 'en')).toMatch(/ · next week: Monday, March 8\n\n$/)
    expect(buildNextDaysLine('2027-02-28', 'en')).not.toContain('next week')
    expect(buildNextDaysLine('2027-02-28', 'ko')).toContain('· 다음 주: 내일 3월 1일 월요일 ·')
  })
  it('no year inside one year, and February ends on its own last day', () => {
    expect(buildNextDaysLine('2027-02-24', 'en')).toMatch(
      /Sunday, February 28 · next week: Monday, March 1 · Tuesday, March 2 · Wednesday, March 3\n\n$/
    )
  })
})

describe('the short form (COUNSELOR_FORM=sheet)', () => {
  const inSheet = <T>(make: () => T): T => {
    vi.stubEnv('COUNSELOR_FORM', 'sheet')
    try {
      return make()
    } finally {
      vi.unstubAllEnvs()
    }
  }
  it('names the next Seollal or Chuseok in Korean, as the older form does: the tables hold no holidays', () => {
    const line = inSheet(() => buildNextDaysLine('2027-02-01', 'ko'))
    expect(line).toMatch(/^\[다가올 7일\] 오늘 2월 1일 월요일 · /)
    expect(line).toContain('다가오는 설날은 2월 7일 일요일')
    expect(inSheet(() => buildNextDaysLine('2027-02-01', 'en'))).not.toMatch(/Seollal|Chuseok/)
  })
  it('needs no word on daeun in the age line: the tables give the ages and dates of each', () => {
    const both = { saju: true, astro: true }
    for (const lang of ['ko', 'en'] as const)
      expect(inSheet(() => buildAgeLine(30, both, lang))).not.toMatch(/대운|daeun/)
    expect(buildAgeLine(30, both, 'ko')).toContain('대운')
  })
})

describe('switchedSources', () => {
  const BOTH = { saju: true, astro: true }
  const ASTRO = { saju: false, astro: true }
  const answer = (sources?: object, content: unknown = 'An answer.') => ({
    role: 'assistant',
    content,
    sources,
  })
  it('true only when an earlier answer used other systems than now', () => {
    expect(switchedSources([], ASTRO)).toBe(false)
    expect(switchedSources([answer(ASTRO)], ASTRO)).toBe(false)
    expect(switchedSources([answer(BOTH)], ASTRO)).toBe(true)
    expect(switchedSources([answer(ASTRO), answer(BOTH)], BOTH)).toBe(true)
  })
  it('an answer without a tag counts as both; questions, empty bubbles and tarot do not count', () => {
    expect(switchedSources([answer()], BOTH)).toBe(false)
    expect(switchedSources([answer()], ASTRO)).toBe(true)
    expect(switchedSources([{ ...answer(BOTH), role: 'user' }], ASTRO)).toBe(false)
    expect(switchedSources([answer(BOTH, ' ')], ASTRO)).toBe(false)
    expect(switchedSources([answer({ saju: false, astro: false })], ASTRO)).toBe(false)
  })
})
