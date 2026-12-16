/**
 * 신년 리포트 v3 — 엔진 달력 모델(buildYearCalendar) 골든. 합성 출생 A/B/C 의 엔진 출력
 * (tests/fixtures/yearReport/*.json — 실제 엔진에서 뽑은 cross + 필요한 사실만)으로 고정한다.
 * 픽스처가 엔진과 어긋나지 않는지는 yearReport.calendarModel.real.node.test.ts 가 본다.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  buildYearCalendar,
  isMoonGuess,
  skySpreadOf,
  calClock,
  calDate,
  calRange,
  findNextUp,
  stretchAt,
  type YearCalendar,
  type YearCalendarFacts,
} from '@/lib/destiny/yearReport/calendarModel'
import type { CrossTimeline } from '@/lib/destiny/yearReport/crossTimeline'

const NOW = new Date('2027-01-20T17:00:00Z')
type Fixture = { cross: CrossTimeline; facts: YearCalendarFacts }
const load = (p: 'A' | 'B' | 'C'): Fixture =>
  JSON.parse(readFileSync(join(__dirname, '../../fixtures/yearReport', `${p}.json`), 'utf-8'))
const FX = { A: load('A'), B: load('B'), C: load('C') }
const cal = (p: 'A' | 'B' | 'C', tz?: string, now = NOW): YearCalendar =>
  buildYearCalendar(FX[p].cross, FX[p].facts, tz ?? FX[p].cross.datesTz, now)

const stretchLine = (c: YearCalendar) =>
  c.stretches.map((s) => `${s.ref} ${s.tone} ${s.area} ${s.from}..${s.to} @${s.anchor}`)
const callLine = (c: YearCalendar) => c.calls.map((s) => `${s.ref} ${s.kind} ${s.from}..${s.to}`)
const dayLine = (c: YearCalendar) => c.days.map((d) => `${d.ref}:${d.kind}:${d.date}`)
const top3Dates = (c: YearCalendar) => c.days.filter((d) => d.top3).map((d) => d.date)

describe('buildYearCalendar — A (Chicago, born 2:20 PM)', () => {
  const c = cal('A')

  it('stretches, tones and your-call stretches', () => {
    expect(stretchLine(c)).toEqual([
      'cv1 clear you 2027-02-03..2027-03-04 @2027-02-13',
      'cv2 mixed people 2027-04-04..2027-05-04 @2027-04-26',
      'cv3 mixed making 2027-06-14..2027-07-06 @2027-07-01',
      'cv4 clear work 2027-07-09..2027-08-06 @2027-07-24',
      'cv5 clear work 2027-08-07..2027-09-02 @2027-08-19',
    ])
    expect(callLine(c)).toEqual([
      'dv1 skyQuiet 2027-10-08..2027-11-06',
      'dv2 skyQuiet 2027-12-07..2028-01-04',
      'dv3 skyQuiet 2028-01-05..2028-02-03',
    ])
    // clear 는 sameTexture === true 일 때만
    for (const s of c.stretches) expect(s.tone === 'clear').toBe(s.sameTexture === true)
    expect(c.stretches.find((s) => s.ref === 'cv2')?.around).toBe(true)
  })

  it('the three days to circle: Feb 13, Jul 24, Aug 19', () => {
    expect(c.top3).toEqual(['cv1', 'cv4', 'cv5'])
    expect(top3Dates(c)).toEqual(['2027-02-13', '2027-07-24', '2027-08-19'])
  })

  it('marked days and counts', () => {
    expect(dayLine(c)).toEqual([
      'kd01:new:2027-02-03',
      'kd02:lunarNewYear:2027-02-06',
      'kd04:peak:2027-02-13',
      'kd05:eclipse:2027-02-20',
      'kd06:birthday:2027-03-12',
      'kd07:peak:2027-04-26',
      'kd09:peak:2027-07-01',
      'kd10:peak:2027-07-24',
      'kd11:eclipse:2027-08-02',
      'kd13:eclipse:2027-08-17',
      'kd14:peak:2027-08-19',
      'end:end:2028-02-04',
    ])
    expect(c.counts).toEqual({
      stretches: 5,
      clear: 3,
      mixed: 2,
      calls: 3,
      days: 12,
      daysInFiles: 11,
      stretchesInFiles: 8,
    })
    // 생일은 파일에서 빠진다(출생 정보 없음)
    const birthday = c.days.find((d) => d.kind === 'birthday')!
    expect(birthday.inFiles).toBe(false)
    expect(birthday.profection).toEqual({ house: 10, area: 'work' })
    expect(c.days.find((d) => d.ref === 'kd02')?.alsoDate).toBe('2027-02-07')
  })

  it('year clocks and range in Central time', () => {
    expect(c.tzLabel.abbr).toBe('CT')
    expect(c.clocks.ipchun).toMatchObject({
      date: '2027-02-03',
      time: '19:46',
      korea: { date: '2027-02-04', time: '10:46' },
    })
    expect(c.clocks.nextIpchun).toMatchObject({ date: '2028-02-04', time: '01:31' })
    // 다음 입춘이 새벽 1:31 이라 범위는 그 전날까지
    expect(c.yearRange).toMatchObject({ from: '2027-02-03', to: '2028-02-03' })
    expect(c.yearRange.label.en).toBe('Feb 3, 2027 – Feb 3, 2028')
    expect(c.yearRange.label.ko).toBe('2027년 2월 3일 – 2028년 2월 3일')
  })

  it('signature, areas and share card', () => {
    expect(c.signature.saju.dayMaster).toMatchObject({
      element: 'fire',
      yinYang: 'yin',
      image: 'candle',
    })
    expect(c.signature.sky?.dominant).toBe('water')
    expect(c.signature.yearEcho).toBe('time')
    expect(c.areas.map((a) => [a.area, a.allClear])).toEqual([
      ['work', true],
      ['you', true],
      ['people', false],
      ['making', false],
    ])
    expect(c.share.count.en).toBe('My saju and my stars meet 5 times in 2027')
    expect(c.share.bars).toHaveLength(5)
    expect(c.unknown).toBeNull()
  })

  it('14 months of day cells with tone, marks and the saju-year edge', () => {
    expect(c.months.map((m) => m.key)).toEqual([
      '2027-01',
      '2027-02',
      '2027-03',
      '2027-04',
      '2027-05',
      '2027-06',
      '2027-07',
      '2027-08',
      '2027-09',
      '2027-10',
      '2027-11',
      '2027-12',
      '2028-01',
      '2028-02',
    ])
    expect(c.window).toEqual({ from: '2027-01-01', to: '2028-02-29' })
    const feb = c.months[1]
    const cell = (d: string) => feb.days.find((x) => x.date === d)!
    expect(cell('2027-02-02')).toMatchObject({ out: true, tone: null })
    expect(cell('2027-02-03')).toMatchObject({ mark: 'new', tone: 'clear', out: false })
    expect(cell('2027-02-13')).toMatchObject({ mark: 'key', ref: 'kd04', tone: 'clear' })
    expect(feb.saju.map((p) => p.kind)).toEqual(['prevYear', 'month'])
    const febNext = c.months[13]
    expect(febNext.days.find((x) => x.date === '2028-02-04')).toMatchObject({ mark: 'end' })
    expect(febNext.days.find((x) => x.date === '2028-02-05')).toMatchObject({ out: true })
  })

  it('per-ref dates are the engine dates the writer may use', () => {
    expect(c.stretches[0].dates).toEqual(['2027-02-03', '2027-02-13', '2027-03-04'])
    expect(c.days.find((d) => d.ref === 'end')?.dates).toEqual(['2028-02-03', '2028-02-04'])
  })
})

describe('buildYearCalendar — B (Los Angeles, birth time unknown)', () => {
  const c = cal('B')

  it('stretches, tones, top3 Apr 9 / May 7 / Jul 21 (the Moon guess is never circled)', () => {
    expect(stretchLine(c)).toEqual([
      'cv1 mixed people 2027-04-04..2027-05-04 @2027-04-09',
      'cv2 clear people 2027-05-05..2027-06-04 @2027-05-07',
      'cv3 mixed work 2027-07-07..2027-08-04 @2027-07-21',
      // Saturn × 정오 차트의 달 — 같은 결이어도 'clear' 로 부르지 않는다(달 자리를 대강만 안다).
      'cv4 mixed home 2027-09-07..2027-10-07 @2027-09-26',
    ])
    const cv4 = c.stretches.find((s) => s.ref === 'cv4')!
    expect(cv4.sameTexture).toBe(true)
    expect(cv4.sky).toMatchObject({ target: 'Moon', approx: true })
    expect(isMoonGuess(cv4.sky)).toBe(true)
    expect(cv4.whyTone.en).toMatch(/only know your Moon roughly/)
    expect(skySpreadOf(cv4.sky)).toBe('moon')
    expect(skySpreadOf(c.stretches.find((s) => s.ref === 'cv1')!.sky)).toBe('weeks')
    const eclipse = c.days.find((d) => d.kind === 'eclipse' && d.sky.some((p) => p.approx))
    if (eclipse) expect(skySpreadOf(eclipse.sky.find((p) => p.approx)!)).toBe('eclipseContact')
    expect(c.unknown?.tail.en).toMatch(/weeks or months when they involve your Moon/)
    expect(c.unknown?.tail.en).toMatch(/Eclipse dates themselves never move/)
    expect(callLine(c)).toEqual([
      'dv1 split 2027-06-05..2027-07-06',
      'dv2 split 2028-01-05..2028-02-02',
    ])
    expect(c.top3).toEqual(['cv1', 'cv2', 'cv3'])
    expect(top3Dates(c)).toEqual(['2027-04-09', '2027-05-07', '2027-07-21'])
  })

  it('marked days, counts, Pacific clocks', () => {
    expect(dayLine(c)).toEqual([
      'kd01:new:2027-02-03',
      'kd02:lunarNewYear:2027-02-06',
      'kd04:eclipse:2027-02-20',
      'kd05:peak:2027-04-09',
      'kd06:peak:2027-05-07',
      'kd11:eclipse:2027-07-18',
      'kd12:peak:2027-07-21',
      'kd13:eclipse:2027-08-02',
      'kd16:peak:2027-09-26',
      'kd20:eclipse:2028-01-11',
      'end:end:2028-02-03',
    ])
    expect(c.counts).toEqual({
      stretches: 4,
      clear: 1,
      mixed: 3,
      calls: 2,
      days: 11,
      daysInFiles: 11,
      stretchesInFiles: 6,
    })
    expect(c.tzLabel.abbr).toBe('PT')
    expect(c.clocks.ipchun).toMatchObject({ date: '2027-02-03', time: '17:46' })
    expect(c.clocks.nextIpchun).toMatchObject({ date: '2028-02-03', time: '23:31' })
    expect(c.yearRange.label.en).toBe('Feb 3, 2027 – Feb 3, 2028')
    expect(c.clocks.solarReturn).toBeNull()
  })

  it('lists what the missing birth time hides, from the engine (no hard-coded pillars)', () => {
    expect(c.unknown?.items.map((i) => i.key)).toEqual([
      'hourPillar',
      'ascendant',
      'houses',
      'profection',
      'solarReturnMoment',
      'moonExact',
      'dayPillarCertain',
    ])
    const day = c.unknown!.items.find((i) => i.key === 'dayPillarCertain')!
    expect(day.tags).toHaveLength(2)
    expect(day.text.en).toMatch(/^Your day column, if you were born at 10:53 PM or later/)
    expect(c.unknown!.title.en).toBe("What we can't see without your birth time")
  })
})

describe('buildYearCalendar — C (New York, gender other)', () => {
  const c = cal('C')

  it('stretches, tones, top3 Mar 5 / Oct 26 / Nov 22', () => {
    expect(stretchLine(c)).toEqual([
      'cv1 mixed work 2027-03-05..2027-04-03 @2027-03-05',
      'cv2 mixed making 2027-04-04..2027-05-04 @2027-04-28',
      'cv3 mixed you 2027-05-05..2027-06-04 @2027-05-23',
      'cv4 mixed work 2027-10-10..2027-11-06 @2027-10-26',
      'cv5 clear home 2027-11-07..2027-12-06 @2027-11-22',
    ])
    expect(callLine(c)).toEqual([
      'dv1 sajuCalm 2027-02-03..2027-03-04',
      'dv2 sajuCalm 2027-06-05..2027-07-06',
      'dv3 sajuCalm 2027-08-07..2027-09-06',
      'dv4 skyQuiet 2027-12-07..2028-01-04',
    ])
    expect(c.top3).toEqual(['cv1', 'cv4', 'cv5'])
    expect(top3Dates(c)).toEqual(['2027-03-05', '2027-10-26', '2027-11-22'])
  })

  it('marked days (at most 14), counts, Eastern clocks, luck cycle left out', () => {
    expect(c.days).toHaveLength(14)
    expect(c.counts).toEqual({
      stretches: 5,
      clear: 1,
      mixed: 4,
      calls: 4,
      days: 14,
      daysInFiles: 13,
      stretchesInFiles: 9,
    })
    expect(c.tzLabel.abbr).toBe('ET')
    expect(c.clocks.ipchun).toMatchObject({ date: '2027-02-03', time: '20:46' })
    expect(c.clocks.nextIpchun).toMatchObject({ date: '2028-02-04', time: '02:31' })
    expect(c.yearRange).toMatchObject({ from: '2027-02-03', to: '2028-02-03' })
    expect(c.unknown?.items.map((i) => i.key)).toEqual(['luckCycle'])
    // 수성 역행은 표시하지 않는다
    expect(
      c.days.every((d) => !d.tags.sky.some((t) => /Mercury turns retrograde/.test(t.en)))
    ).toBe(true)
  })
})

describe('buildYearCalendar — viewer time zone and now', () => {
  it('re-reads only the clocks in another time zone (A in Pacific and Eastern time)', () => {
    const pt = cal('A', 'America/Los_Angeles')
    expect(pt.tzLabel.abbr).toBe('PT')
    expect(pt.clocks.ipchun).toMatchObject({ date: '2027-02-03', time: '17:46' })
    expect(pt.clocks.nextIpchun).toMatchObject({ date: '2028-02-03', time: '23:31' })
    expect(pt.yearRange.label.en).toBe('Feb 3, 2027 – Feb 3, 2028')
    expect(stretchLine(pt)).toEqual(stretchLine(cal('A')))
    const et = cal('A', 'America/New_York')
    expect(et.clocks.ipchun).toMatchObject({ date: '2027-02-03', time: '20:46' })
    expect(et.clocks.nextIpchun).toMatchObject({ date: '2028-02-04', time: '02:31' })
    expect(et.yearRange).toMatchObject({ to: '2028-02-03' })
  })

  it('is pure: same input, same output; now only moves asOf and nextUp', () => {
    expect(cal('A')).toEqual(cal('A'))
    const a = cal('A', undefined, new Date('2027-07-15T12:00:00Z'))
    expect(a.asOf).toBe('2027-07-15')
    expect(a.nextUp).toMatchObject({ ref: 'cv4', now: true })
    expect({ ...a, asOf: null, nextUp: null }).toEqual({ ...cal('A'), asOf: null, nextUp: null })
  })

  it('findNextUp / stretchAt', () => {
    const c = cal('A')
    expect(findNextUp(c, '2027-01-20')).toMatchObject({ ref: 'cv1', now: false })
    expect(findNextUp(c, '2027-09-20')).toMatchObject({ kind: 'call', ref: 'dv1', now: false })
    expect(findNextUp(c, '2028-02-10')).toBeNull()
    expect(stretchAt(c, '2027-10-10')).toBe('dv1')
    expect(stretchAt(c, '2027-05-20')).toBeNull()
  })
})

describe('date labels', () => {
  it('formats dates, ranges and clocks in both languages', () => {
    expect(calDate('2027-02-03', 'en', 2027)).toBe('Feb 3')
    expect(calDate('2028-01-05', 'en', 2027)).toBe('Jan 5, 2028')
    expect(calDate('2028-01-05', 'ko', 2027)).toBe('2028년 1월 5일')
    expect(calRange('2027-12-07', '2028-01-04', 'en', 2027)).toBe('Dec 7 – Jan 4, 2028')
    expect(calClock('19:46', 'en')).toBe('7:46 PM')
    expect(calClock('01:31', 'ko')).toBe('오전 1시 31분')
  })
})
