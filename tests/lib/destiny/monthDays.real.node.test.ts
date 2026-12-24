/**
 * 그 달의 날마다(## MONTH DAYS / ## 그 달의 날마다) — 질문이 짚은 달의 모든 날을 실제 계산으로 고정한다.
 *
 *  - 날 줄 = 같은 날짜의 ## DAILY 줄과 같은 간지·십성·사실(하늘 칸과 오늘 표시만 다르다).
 *  - 월주 줄 = 같은 달의 ## MONTHS AHEAD 줄과 같은 사실.
 *  - 하늘 — 2027년의 알려진 날짜(일식·월식, 수성의 역행)와 맞는다.
 *  - 시각 미상이면 달·상승점·중천점이 없고 흔들리는 점에 ~, 점성만이면 일이 있는 날만, 사주만이면 하늘 없음.
 *  - 태어나기 전 날은 없고, (오늘)·(지난 날)은 보는 사람의 날짜, 이미 14일 줄이 덮는 이번 달은 싣지 않는다.
 *
 * 전역 setup 이 swisseph 를 모킹하므로 unmock 하고 node 에서 돈다.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildWholeContext: buildDestinyContext } = await import('../../helpers/wholeContext')
const { buildCounselorMonthDays } = await import('@/lib/destiny/counselorContextCache')

const NOW = new Date('2026-12-26T03:00:00Z')
const SEOUL = {
  birthDate: '1991-04-18',
  birthTime: '07:20',
  gender: 'female' as const,
  timezone: 'Asia/Seoul',
  latitude: 37.5665,
  longitude: 126.978,
}
const SEOUL_NO_TIME = { ...SEOUL, birthTime: '', birthTimeUnknown: true }
const BOTH = { saju: true, astro: true }
const SAJU = { saju: true, astro: false }
const ASTRO = { saju: false, astro: true }

const days = (
  text: string,
  o: Partial<{ who: object; lang: 'en' | 'ko'; sources: typeof BOTH; now: Date }> = {}
) =>
  buildCounselorMonthDays(
    (o.who ?? SEOUL) as never,
    o.lang ?? 'en',
    o.sources ?? BOTH,
    [text],
    o.now ?? NOW
  )
/** 줄의 간지와 사실 — 날짜·요일·오늘 표시, 하늘 칸, '(寅 absent)' 꼬리를 뗀다. */
const facts = (row: string) =>
  row
    .slice(row.search(/[\u4e00-\u9fff]{2} \([A-Z]/))
    .replace(/ · planets .*$/, '')
    .replace(/ \([\u4e00-\u9fff] absent\)/g, '')

describeRealEphemeris('the days of a named month (real calculation, pinned now)', () => {
  it('each day is the same row as in DAILY, each month pillar the same as in MONTHS AHEAD', async () => {
    const { daily } = await buildDestinyContext(SEOUL, NOW, 'en', undefined, BOTH)
    const january = (await days('How is January 2027?')).split('\n')
    expect(january[0]).toMatch(
      /^## MONTH DAYS 2027-01 \(every day of the month; columns as in DAILY/
    )
    const rows = january.filter((l) => /^2027-01-/.test(l))
    expect(rows).toHaveLength(31)
    const dailyRows = daily.split('\n').filter((l) => /^2027-01-0\d [A-Z][a-z]{2} /.test(l))
    expect(dailyRows.length).toBeGreaterThanOrEqual(7)
    for (const d of dailyRows)
      expect(facts(rows.find((r) => r.startsWith(d.slice(0, 14)))!)).toBe(facts(d))

    const march = (await days('best days in March 2027?')).split('\n')
    const months = march.filter((l) => l.startsWith('month '))
    expect(months.map((l) => l.slice(6, 30))).toEqual([
      '2027-02-04~2027-03-05 壬寅',
      '2027-03-06~2027-04-04 癸卯',
    ])
    for (const m of months) {
      const span = m.slice(6, 27)
      const ahead = daily.split('\n').find((l) => l.startsWith(`${span} `))!
      expect(facts(m)).toBe(facts(ahead).replace(/ \(Ipchun: [^)]*\)/, ''))
    }
  })

  it('the sky of 2027 lands on its known dates', async () => {
    const at = async (month: string, ymd: string) =>
      (await days(`${month} 2027?`)).split('\n').find((l) => l.startsWith(ymd)) ?? ''
    expect(await at('February', '2027-02-07')).toContain(
      'annular solar eclipse (new moon) in Aquarius'
    )
    expect(await at('February', '2027-02-21')).toContain(
      'penumbral lunar eclipse (full moon) in Virgo'
    )
    expect(await at('August', '2027-08-02')).toContain('total solar eclipse (new moon) in Leo')
    expect(await at('June', '2027-06-11')).toContain('Mercury turns retrograde')
    expect(await at('July', '2027-07-05')).toContain('Mercury turns direct')
    // 식이 아닌 삭과 보름달.
    expect(await at('March', '2027-03-08')).toContain('new moon in Pisces')
    expect(await at('March', '2027-03-22')).toContain('full moon in Libra')
  })

  it('unknown birth time: no hour pillar, no Moon or angles, a moving point is marked ~', async () => {
    const text = await days('March 2027?', { who: SEOUL_NO_TIME })
    expect(text).toMatch(/a planet to the natal Sun, Mercury, Venus, Mars \(R/)
    expect(text).not.toMatch(/ hour(?=[ ,·]|$)|\] ~?(?:Moon|ASC|MC)\b/m)
    expect(text).toMatch(/\] ~(?:Sun|Mercury|Venus|Mars)\b/)
  })

  it('one source at a time, in both languages', async () => {
    const saju = await days('2027년 3월은 어때요?', { lang: 'ko', sources: SAJU })
    expect(saju.split('\n')[0]).toBe(
      '## 그 달의 날마다 2027-03 (그 달의 모든 날; 칸은 일진과 같음)'
    )
    expect(saju).not.toMatch(/하늘|수성|금성/)
    const astro = await days('How is March 2027?', { sources: ASTRO })
    expect(astro).not.toMatch(/[\u4e00-\u9fff]|DAILY|Killings/)
    const rows = astro.split('\n').slice(1)
    expect(rows.length).toBeLessThan(31)
    expect(rows.every((l) => /^2027-03-\d\d [A-Z][a-z]{2}: \S/.test(l))).toBe(true)
    expect(await days('2027년 3월은 어때요?', { lang: 'ko', sources: ASTRO })).toMatch(
      /^2027-03-22 월: .*천칭자리 보름달/m
    )
  })

  it('two months at most, days before birth left out, nothing without a month', async () => {
    const two = await days('March or April 2027?', { sources: SAJU })
    expect(two.match(/^## MONTH DAYS 2027-0\d/gm)).toEqual([
      '## MONTH DAYS 2027-03',
      '## MONTH DAYS 2027-04',
    ])
    const born = (await days('What was happening in April 1991?', { sources: SAJU })).split('\n')
    expect(born.filter((l) => /^1991-04-/.test(l))[0]).toMatch(/^1991-04-18 /)
    expect(await days('When will I marry?')).toBe('')
    expect(await days('Is March 2027 good?', { who: { ...SEOUL, birthDate: '' } })).toBe('')
  })

  it("today and past days by the viewer's date; a month DAILY already covers is left out", async () => {
    // 12월 26일 — 남은 날(26~31일)은 모두 14일 줄에 있다.
    expect(await days('best days this month?')).toBe('')
    const now = new Date('2026-12-10T03:00:00Z')
    const month = await days('best days this month?', { sources: SAJU, now })
    expect(month).toMatch(/^2026-12-09 Wed \(past\) /m)
    expect(month).toMatch(/^2026-12-10 Thu \(today\) /m)
    expect(month).toMatch(/^2026-12-11 Fri 己未 /m)
    // 뉴욕에서 보는 사람에겐 아직 9일이다.
    const newYork = await days('best days this month?', {
      sources: SAJU,
      now,
      who: { ...SEOUL, userTimezone: 'America/New_York' },
    })
    expect(newYork).toMatch(/^2026-12-09 Wed \(today\) /m)
  })
})
