/**
 * 시리즈 슬롯 (series.ts) — 2027 불 양띠 해 카운트다운 + 12띠 다음 7일.
 * 골든: 2027 세운 丁未, 입춘 2027-02-04T01:46Z (= 2/3 8:46pm ET), 설날(엔진 한국 음력 1/1) 2027-02-07.
 * (미국 달력의 Lunar New Year 는 중국 시간 기준 2/6 — 엔진은 한국 시간 기준이라 하루 늦다.)
 * 창 경계, 연지 未 × 12띠 관계, 소재의 영어 전용·금지 문구·하늘 주장 없음, 링크 대상 존재,
 * 순수성(시계를 읽지 않음).
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { existsSync } from 'node:fs'
import path from 'node:path'
import {
  SERIES_ALL_ANIMALS_CAROUSEL,
  Y2027_START,
  WEEK12_WARMUP_START,
  activeSeries,
  addDays,
  animalNameEn,
  animalTagEn,
  daysBetween,
  seriesCampaign,
  seriesSubject,
  seriesTopic,
  seriesYearFacts,
  socialSeriesEnabled,
  yearRelations,
} from '@/lib/social/series'
import { ZODIAC_ANIMALS, getAnimalBySlug } from '@/lib/fortune/zodiacDaily'
import { HANGUL_RE, SKY_CLAIM_RE, bannedHits } from '@/lib/social/publicTextRules'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'

afterEach(() => {
  vi.useRealTimers()
  delete process.env.SOCIAL_SERIES
})

function everyDay(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

describe('2027 facts from the engine (goldens)', () => {
  it('year pillar 丁未, Ipchun 2027-02-04T01:46Z = Wed Feb 3 8:46pm ET, Seollal 2027-02-07', () => {
    const f = seriesYearFacts()
    expect(f.pillar).toEqual({ stem: '丁', branch: '未' })
    expect(f.ipchunUtc).toBe('2027-02-04T01:46:00.000Z')
    expect(f.ipchunEtDate).toBe('2027-02-03')
    expect(f.ipchunEtLabel).toBe('Wed Feb 3, 8:46pm ET')
    expect(f.seollal).toBe('2027-02-07')
  })

  it('year branch 未 × each birth-year animal — same table as /fortune', () => {
    const rel = Object.fromEntries(yearRelations().map((r) => [r.animal.slug, r.relation]))
    expect(rel).toEqual({
      rat: 'hai',
      ox: 'chung',
      tiger: 'geuk-out',
      rabbit: 'samhap',
      dragon: 'bihwa',
      snake: 'seng-out',
      horse: 'yukhap',
      sheep: 'same',
      monkey: 'seng-in',
      rooster: 'seng-in',
      dog: 'xing',
      pig: 'samhap',
    })
    const grades = Object.fromEntries(yearRelations().map((r) => [r.animal.slug, r.grade]))
    expect(grades.ox).toBe(1)
    expect(grades.horse).toBe(5)
    expect(grades.rabbit).toBe(5)
  })

  it('the engine says Sheep; social copy says Goat (tag #yearofthegoat, page /fortune/sheep)', () => {
    const sheep = getAnimalBySlug('sheep')!
    expect(animalNameEn(sheep)).toBe('Goat')
    expect(animalTagEn(sheep)).toBe('#yearofthegoat')
    expect(animalNameEn(getAnimalBySlug('rat')!)).toBe('Rat')
  })
})

describe('activeSeries — window edges (social day, America/New_York)', () => {
  it.each([
    ['2026-12-16', null],
    [WEEK12_WARMUP_START, 'week12'],
    ['2026-12-25', 'week12'],
    [Y2027_START, 'y2027'],
    ['2027-02-03', 'y2027'],
    ['2027-02-06', 'y2027'],
    ['2027-02-07', 'y2027'],
    ['2027-02-08', 'week12'],
    ['2027-06-30', 'week12'],
    ['not-a-date', null],
  ])('%s → %s', (date, expected) => {
    expect(activeSeries(date)).toBe(expected)
  })

  it('SOCIAL_SERIES=off|false|0 turns the slot off (default on)', () => {
    expect(socialSeriesEnabled()).toBe(true)
    for (const v of ['off', 'False', '0']) {
      process.env.SOCIAL_SERIES = v
      expect(socialSeriesEnabled()).toBe(false)
    }
    process.env.SOCIAL_SERIES = 'on'
    expect(socialSeriesEnabled()).toBe(true)
  })
})

describe('y2027 topics', () => {
  it('one animal per day on a 12-day cycle from Dec 26 (Rat), year-vs-your-animal frame', () => {
    const first = seriesTopic('2026-12-26')!
    expect(first.series).toBe('y2027')
    expect(first.slug).toBe('rat')
    expect(first.subject.nameEn).toBe('2027 Fire Goat year for Rat-year people')
    expect(first.subject.ctaPath).toBe('/fortune/rat')
    expect(first.subject.tagsEn).toEqual(['#yearoftherat', '#lunarnewyear'])
    expect(first.angleEn).toMatch(/year vs the reader's own birth-year animal/)
    expect(first.angleEn).toMatch(/Never compare two animals with each other/)
    expect(seriesTopic('2027-01-06')!.slug).toBe('pig')
    expect(seriesTopic('2027-01-07')!.slug).toBe('rat')
    expect(seriesTopic('2027-01-01')!.slug).toBe('horse')
    expect(seriesTopic('2027-01-02')!.slug).toBe('sheep')
  })

  it('details carry the engine relation and the countdown to Ipchun and Seollal', () => {
    const t = seriesTopic('2026-12-26')!
    const kw = t.subject.keywordsEn
    expect(kw[0]).toBe('2027 year pillar: Fire Goat (丁未), called Sheep in some charts')
    expect(kw[1]).toBe('Rat branch 子 meets the year branch 未: quiet-friction pairing (hae)')
    expect(kw.some((k) => k.includes('39 days away') && k.includes('Wed Feb 3, 8:46pm ET'))).toBe(
      true
    )
    expect(
      kw.some((k) => k.startsWith('Seollal (Korean Lunar New Year): Sun Feb 7, 43 days'))
    ).toBe(true)
    // Goat 의 날: Ox 는 정면 충(chung).
    const ox = seriesTopic('2026-12-27')!
    expect(ox.subject.keywordsEn.join(' | ')).toContain('direct clash (chung)')
  })

  it('fixed subjects: Ipchun evening (Feb 3 ET) and Seollal (Feb 7) cover every animal', () => {
    const ipchun = seriesTopic('2027-02-03')!
    expect(ipchun.slug).toBe('all')
    expect(ipchun.subject.nameEn).toBe('The Fire Goat year starts tonight, 8:46pm ET')
    expect(ipchun.subject.ctaPath).toBe('/fortune')
    expect(ipchun.subject.keywordsEn.join(' | ')).toContain('begins the Goat year tonight')
    const groups = ipchun.subject.keywordsEn.filter((k) => /^(Warmest|Support|Take-care)/.test(k))
    expect(groups).toEqual([
      'Warmest years: Rabbit (three-harmony pairing (samhap)), Horse (six-harmony pairing (yukhap)), Pig (three-harmony pairing (samhap))',
      'Support comes in: Monkey (the year feeds your sign), Rooster (the year feeds your sign)',
      'Take-care years: Rat (quiet-friction pairing (hae)), Ox (direct clash (chung)), Dog (friction pairing (hyeong))',
    ])
    const seollal = seriesTopic('2027-02-07')!
    expect(seollal.slug).toBe('all')
    expect(seollal.subject.keywordsEn.join(' | ')).toContain(
      'Seollal (Korean Lunar New Year) is today, Sun Feb 7'
    )
    expect(seollal.subject.keywordsEn.join(' | ')).toContain('the Goat year began at Ipchun')
  })
})

describe('week12 topics', () => {
  it('Mondays are the all-animals week (12 animals, best day each) for the IG carousel', () => {
    const mon = seriesTopic('2027-02-08')! // Monday
    expect(mon.series).toBe('week12')
    expect(mon.slug).toBe('all')
    expect(mon.carouselHint).toBe(SERIES_ALL_ANIMALS_CAROUSEL)
    expect(mon.subject.nameEn).toBe("This week's best day for each of the 12 animals (Feb 8-14)")
    const text = mon.subject.keywordsEn.join(' | ')
    for (const a of ZODIAC_ANIMALS) expect(text).toContain(`${animalNameEn(a)}: `)
    expect(mon.subject.keywordsEn).toHaveLength(6)
  })

  it('other days: one animal by JDN, best and careful day inside the next 7 days', () => {
    const date = '2027-02-10' // Wednesday
    const t = seriesTopic(date)!
    const [y, m, d] = date.split('-').map(Number)
    expect(t.slug).toBe(ZODIAC_ANIMALS[computeDayPillarIndices(y, m, d).jdn % 12].slug)
    expect(t.subject.nameEn).toMatch(/^Week ahead for \w+-year people \(Feb 10-16\)$/)
    expect(t.subject.ctaPath).toBe(`/fortune/${t.slug}`)
    const best = t.subject.keywordsEn.find((k) => k.startsWith('Best day: '))!
    expect(best).toMatch(/^Best day: (Wed|Thu|Fri|Sat|Sun|Mon|Tue) Feb (1[0-6]), /)
  })

  it('a month-crossing range is labelled across months', () => {
    expect(seriesTopic('2027-02-24')!.subject.nameEn).toMatch(/\(Feb 24-Mar 2\)$/)
  })
})

describe('every series subject Dec 2026 – Mar 2027 is safe to hand to the writer', () => {
  const days = everyDay('2026-12-17', '2027-03-31')

  it('exists every day, English-only, no banned phrases, no sky claims, real link target', () => {
    for (const date of days) {
      const t = seriesTopic(date)
      expect(t, date).not.toBeNull()
      const s = t!.subject
      const en = [s.nameEn, ...s.keywordsEn, ...(s.tagsEn ?? []), t!.angleEn]
      for (const line of en) {
        expect(HANGUL_RE.test(line), `${date}: ${line}`).toBe(false)
      }
      const publicish = [s.nameEn, ...s.keywordsEn].join('\n')
      expect(bannedHits(publicish), date).toEqual([])
      expect(SKY_CLAIM_RE.test(publicish), date).toBe(false)
      // 링크 대상: /fortune 또는 /fortune/<엔진 slug>.
      const p = s.ctaPath!
      expect(p === '/fortune' || /^\/fortune\/[a-z]+$/.test(p), `${date}: ${p}`).toBe(true)
      if (p !== '/fortune') expect(getAnimalBySlug(p.split('/')[2]), p).not.toBeNull()
      for (const tag of s.tagsEn ?? []) expect(tag).toMatch(/^#[a-z]+$/)
    }
    expect(existsSync(path.join(process.cwd(), 'src/app/fortune/[animal]/page.tsx'))).toBe(true)
    expect(existsSync(path.join(process.cwd(), 'src/app/fortune/page.tsx'))).toBe(true)
  })

  it('each animal comes round once every 12 y2027 days (no repeat inside the 3-day subject window)', () => {
    const ys = everyDay(Y2027_START, '2027-02-02').map((d) => seriesTopic(d)!.slug)
    for (let i = 0; i + 12 < ys.length; i++) expect(ys[i + 12]).toBe(ys[i])
    for (let i = 0; i + 1 < ys.length; i++) expect(ys[i + 1]).not.toBe(ys[i])
  })

  it('pure: the same date gives the same topic whatever the clock says', () => {
    const a = JSON.stringify(seriesTopic('2027-01-15'))
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2030-07-01T03:00:00Z'))
    expect(JSON.stringify(seriesTopic('2027-01-15'))).toBe(a)
    expect(seriesSubject('2027-01-15')).toEqual(JSON.parse(a).subject)
  })

  it('helpers: daysBetween / addDays / seriesCampaign', () => {
    expect(daysBetween('2026-12-26', '2027-02-03')).toBe(39)
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(seriesCampaign('y2027', 'sheep')).toBe('y27_sheep')
    expect(seriesCampaign('week12', 'all')).toBe('wk_all')
    expect(seriesCampaign('week12', 'R/a t')).toBe('wk_rat')
  })
})
