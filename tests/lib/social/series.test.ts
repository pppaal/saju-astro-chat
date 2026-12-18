/**
 * 시리즈 슬롯 (series.ts) — 2027 불 양띠 해 카운트다운 + 12띠 다음 7일.
 * 골든: 2027 세운 丁未, 입춘 2027-02-04T01:46Z (= 2/3 8:46pm ET = 5:46pm PT), 설날(엔진 한국 음력
 * 1/1) 2027-02-07, 미국·중국 달력의 Lunar New Year 2027-02-06 (카운트다운 끝 = 2/6).
 * 창 경계, 연지 未 × 12띠 관계, 소재의 영어 전용·금지/안전 문구·하늘 주장 없음, 링크 대상 존재,
 * 다음 7일 상세에 "today" 없음, 조심할 날이 미국 공휴일이 아님, 7일 안 엔진 문장 반복 없음,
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
  week12CycleOffset,
  yearRelations,
} from '@/lib/social/series'
import { SIMILAR_DAYS } from '@/lib/social/repeatGuard'
import { ZODIAC_ANIMALS, getAnimalBySlug } from '@/lib/fortune/zodiacDaily'
import { HANGUL_RE, SKY_CLAIM_RE, bannedHits, copySafetyHits } from '@/lib/social/publicTextRules'
import { holidayNameEn, usHolidayName } from '@/lib/social/holidays'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'

afterEach(() => {
  vi.useRealTimers()
  delete process.env.SOCIAL_SERIES
  delete process.env.YEAR_REPORT_2027
})

function everyDay(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

describe('2027 facts from the engine (goldens)', () => {
  it('year pillar 丁未, Ipchun 2027-02-04T01:46Z = Wed Feb 3 8:46pm ET / 5:46pm PT, LNY Feb 6 (US), Seollal Feb 7', () => {
    const f = seriesYearFacts()
    expect(f.pillar).toEqual({ stem: '丁', branch: '未' })
    expect(f.ipchunUtc).toBe('2027-02-04T01:46:00.000Z')
    expect(f.ipchunEtDate).toBe('2027-02-03')
    expect(f.ipchunEtLabel).toBe('Wed Feb 3, 8:46pm ET (5:46pm PT)')
    expect(f.seollal).toBe('2027-02-07')
    // 미국 달력·#lunarnewyear 는 2/6 — 카운트다운 끝과 설명 글은 이 날.
    expect(f.lunarNewYear).toBe('2027-02-06')
    expect(usHolidayName(f.lunarNewYear)).toBe('Lunar New Year')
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
    ['2027-02-07', 'week12'],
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
    // 성장 계획 #2 — y2027 글의 링크는 무료 2027 미리보기(띠 운세 페이지가 아니다).
    expect(first.subject.ctaPath).toBe('/2027')
    expect(first.subject.tagsEn).toEqual(['#yearoftherat', '#lunarnewyear'])
    expect(first.angleEn).toMatch(/year vs the reader's own birth-year animal/)
    expect(first.angleEn).toMatch(/Never compare two animals with each other/)
    expect(seriesTopic('2027-01-06')!.slug).toBe('pig')
    expect(seriesTopic('2027-01-07')!.slug).toBe('rat')
    expect(seriesTopic('2027-01-01')!.slug).toBe('horse')
    expect(seriesTopic('2027-01-02')!.slug).toBe('sheep')
  })

  it('details carry the engine relation, the birth years and the countdown to Ipchun and Lunar New Year', () => {
    const t = seriesTopic('2026-12-26')!
    expect(t.facet).toBe('branch')
    const kw = t.subject.keywordsEn
    expect(kw[0]).toBe('2027 is the Fire Goat year')
    expect(kw[1]).toBe(
      'The 2027 Goat year vs your Rat sign: quiet friction with your sign (optional Saju term: hae)'
    )
    expect(kw).toContain('Year tone for Rat-year people: a year that asks for patience')
    expect(kw).toContain(
      'Rat-year people: born 1960, 1972, 1984 or 1996 (a January or early-February birthday counts as the year before)'
    )
    const countdown = kw.find((k) => k.startsWith('Ipchun'))!
    expect(countdown).toContain('Wed Feb 3, 8:46pm ET (5:46pm PT), 39 days away')
    expect(countdown).toContain('Lunar New Year: Sat Feb 6 (42 days away)')
    // Ox 의 날(돌아가는 면 = 천간): 정면 충(chung)은 "변화의 해"로, 불운·경고 없이.
    const ox = seriesTopic('2026-12-27')!
    expect(ox.facet).toBe('stem')
    expect(ox.subject.nameEn).toBe("2027's Fire for Ox-year people")
    const oxText = ox.subject.keywordsEn.join(' | ')
    expect(oxText).toContain('a direct clash with your sign; the Goat sits opposite your animal')
    expect(oxText).toContain('(optional Saju term: chung)')
    expect(oxText).toContain('a year of change')
    expect(oxText).not.toMatch(/caution|take care|unlucky|excellent/i)
  })

  it('y2027 details are plain words for first-timers: no hanja, no "heavenly stem"/"branch", Saju terms only as one optional term', () => {
    // 2026-12 검증 리뷰: 1/1 말띠 브리프에 丁·未·午·丁未 + heavenly stem · branch · yukhap 이 겹쳐 있었고,
    // 입춘 설명 글에 로마자 용어 5개, 틀은 "relation names exactly" 를 요구했다.
    const first = seriesTopic(Y2027_START)!
    expect(first.angleEn).not.toContain('relation names')
    expect(first.angleEn).toContain('dates and birth years in the details exactly')
    expect(first.angleEn).toContain('"optional Saju term" in the details may be named once')
    for (let i = 0; i < daysBetween(Y2027_START, '2027-02-06') + 1; i++) {
      const date = addDays(Y2027_START, i)
      const t = seriesTopic(date)!
      expect(t.series, date).toBe('y2027')
      for (const line of t.subject.keywordsEn) {
        expect(line, `${date}: ${line}`).not.toMatch(/[\u4e00-\u9fff]/)
        expect(line, `${date}: ${line}`).not.toMatch(/heavenly stem|\bbranch\b|year pillar/i)
        const main = line.replace(/ \(optional Saju term: [a-z]+\)/, '')
        expect(main, `${date}: ${line}`).not.toMatch(/\b(chung|hyeong|hae|pa|yukhap|samhap)\b/)
        expect(line.match(/optional Saju term/g)?.length ?? 0).toBeLessThanOrEqual(1)
      }
      expect(
        t.subject.keywordsEn.join('\n').match(/optional Saju term/g)?.length ?? 0,
        date
      ).toBeLessThanOrEqual(1)
    }
  })

  it('birth years cover 1960-2007, four per animal, and say that January birthdays count as the year before', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 12; i++) {
      const t = seriesTopic(addDays(Y2027_START, i))!
      const line = t.subject.keywordsEn.find((k) => / born \d{4}/.test(k))!
      const years = [...line.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => Number(m[0]))
      expect(years).toHaveLength(4)
      for (const y of years) seen.add(y)
      expect(line).toContain('a January or early-February birthday counts as the year before')
    }
    expect(seen.size).toBe(48)
    expect(Math.min(...seen)).toBe(1960)
    expect(Math.max(...seen)).toBe(2007)
  })

  it('fixed subjects: Ipchun evening (Feb 3 ET) and Lunar New Year (Sat Feb 6, US date) cover every animal', () => {
    const ipchun = seriesTopic('2027-02-03')!
    expect(ipchun.slug).toBe('all')
    expect(ipchun.subject.nameEn).toBe('The Fire Goat year starts tonight, 8:46pm ET (5:46pm PT)')
    expect(ipchun.subject.ctaPath).toBe('/2027')
    const text = ipchun.subject.keywordsEn.join(' | ')
    expect(text).toContain('begins the Goat year tonight, Wed Feb 3, 8:46pm ET (5:46pm PT)')
    // 2026-12 리뷰: "this moment"(2027년 2/3 8:46pm ET) 기준이 아니라 각자 태어난 해의 입춘 기준.
    expect(text).toContain(
      'a birthday before Ipchun in your own birth year (Feb 3-5, depending on the year) belongs to the previous animal'
    )
    expect(text).not.toContain('this moment')
    const groups = ipchun.subject.keywordsEn.filter((k) => /^The year (works|asks)/.test(k))
    expect(groups).toEqual([
      'The year works with: Rabbit (three harmony), Horse (six harmony), Monkey (the year feeds your sign), Rooster (the year feeds your sign), Pig (three harmony)',
      'The year asks for patience from: Rat (quiet friction), Ox (a direct clash), Dog (friction)',
    ])
    expect(text).not.toMatch(/pairing|take-care|warmest/i)
    const lny = seriesTopic('2027-02-06')!
    expect(lny.slug).toBe('all')
    expect(lny.subject.nameEn).toBe('Lunar New Year 2027: the Year of the Goat')
    const lnyText = lny.subject.keywordsEn.join(' | ')
    expect(lnyText).toContain('Lunar New Year: Sat Feb 6, 2027')
    expect(lnyText).toContain('Seollal (Korean Lunar New Year) is Sun Feb 7, a day later')
    expect(lnyText).toContain('born 1967, 1979, 1991 or 2003')
    expect(lnyText).toContain('2027 in Korean astrology: yin Fire over Earth, the Fire Goat')
    // 2/7 은 이제 다음 7일 시리즈(설명 글이 하루 늦게 나가지 않는다).
    expect(seriesTopic('2027-02-07')!.series).toBe('week12')
  })
})

describe('y2027 links when the year report flag is off (/2027 is a 404)', () => {
  it('animal days fall back to /fortune/<animal>, Ipchun and Lunar New Year to /fortune, with the old link truth', () => {
    process.env.YEAR_REPORT_2027 = 'off'
    const first = seriesTopic('2026-12-26')!
    expect(first.series).toBe('y2027')
    expect(first.subject.ctaPath).toBe('/fortune/rat')
    expect(first.angleEn).toMatch(/free daily reading for this animal/)
    expect(first.angleEn).not.toMatch(/2027 preview/)
    const facts = seriesYearFacts()
    const ipchun = seriesTopic(facts.ipchunEtDate)!
    expect(ipchun.subject.ctaPath).toBe('/fortune')
    expect(ipchun.angleEn).toMatch(/free daily readings for all 12 animals/)
    const lny = seriesTopic(facts.lunarNewYear)!
    expect(lny.subject.ctaPath).toBe('/fortune')
    expect(lny.angleEn).toMatch(/free daily readings for all 12 animals/)
    // 다시 켜면 /2027.
    delete process.env.YEAR_REPORT_2027
    expect(seriesTopic('2026-12-26')!.subject.ctaPath).toBe('/2027')
    expect(seriesTopic(facts.ipchunEtDate)!.subject.ctaPath).toBe('/2027')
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
    // 3띠씩 4줄 — 캐러셀 4장과 같은 묶음(브리프는 앞 6줄만 보낸다).
    expect(mon.subject.keywordsEn).toHaveLength(4)
    expect(mon.subject.keywordsEn[0]).toMatch(
      /^Rat: \w{3} \w{3} \d{1,2} \([^)]+\) · Ox: .+ · Tiger: /
    )
  })

  it('Monday frames say never "today" (the all-animal post and its carousel); a holiday start adds one detail line', () => {
    // 2026-12 검증 리뷰: 월요일 12띠 글은 "today" 를 쓰면 매번 거절됐는데 틀은 그걸 말하지 않았다.
    const mon = seriesTopic('2026-12-21')!
    expect(mon.slug).toBe('all')
    expect(mon.angleEn).toContain('never write "today"')
    expect(SERIES_ALL_ANIMALS_CAROUSEL).toContain('never write "today"')
    expect(mon.subject.keywordsEn.some((k) => k.startsWith('The week starts on a holiday'))).toBe(
      false
    )
    // 대통령의 날(월) — 12띠 글에도 공휴일 줄.
    const presidents = seriesTopic('2027-02-15')!
    expect(presidents.slug).toBe('all')
    expect(presidents.subject.keywordsEn).toHaveLength(5)
    expect(presidents.subject.keywordsEn[4]).toBe(
      "The week starts on a holiday: Mon Feb 15 is Presidents' Day"
    )
    // 크리스마스 이브(목) 띠 글.
    const eve = seriesTopic('2026-12-24')!
    expect(eve.subject.keywordsEn).toContain(
      'The week starts on a holiday: Thu Dec 24 is Christmas Eve'
    )
    expect(eve.angleEn).toContain('only in the sentence that greets that holiday')
    expect(seriesTopic('2026-12-22')!.subject.keywordsEn.join('\n')).not.toContain('holiday')
  })

  it('other days: one animal by JDN (+ the post-y2027 offset), best and careful day inside the next 7 days', () => {
    const date = '2027-02-10' // Wednesday
    const t = seriesTopic(date)!
    const [y, m, d] = date.split('-').map(Number)
    expect(t.slug).toBe(
      ZODIAC_ANIMALS[(computeDayPillarIndices(y, m, d).jdn + week12CycleOffset()) % 12].slug
    )
    expect(t.subject.nameEn).toMatch(/^Week ahead for \w+-year people \(Feb 10-16\)$/)
    expect(t.subject.ctaPath).toBe(`/fortune/${t.slug}`)
    const best = t.subject.keywordsEn.find((k) => k.startsWith('Best day: '))!
    expect(best).toMatch(/^Best day: (Wed|Thu|Fri|Sat|Sun|Mon|Tue) Feb (1[0-6]), /)
  })

  it('the warm-up (Dec 17-25) follows the JDN cycle with no offset (Dec 17 Rat)', () => {
    expect(seriesTopic('2026-12-17')!.slug).toBe('rat')
    for (const date of everyDay('2026-12-17', '2026-12-25')) {
      const t = seriesTopic(date)!
      if (t.slug === 'all') continue
      const [y, m, d] = date.split('-').map(Number)
      expect(t.slug, date).toBe(ZODIAC_ANIMALS[computeDayPillarIndices(y, m, d).jdn % 12].slug)
    }
  })

  it('hand-off: no week12 animal repeats a y2027 animal within the 7-day repeat window (Feb 4 Dragon → Feb 7 Horse)', () => {
    // 2026-12 리뷰: 2/4 y2027 Dragon('years' 면) 다음 2/7 week12 Dragon — 같은 출생 연도·경계가
    // 사흘 만에 다시 나가 반복 방지에 걸렸다.
    expect(week12CycleOffset()).toBe(2)
    expect(seriesTopic('2027-02-04')!.slug).toBe('dragon')
    expect(seriesTopic('2027-02-05')!.slug).toBe('snake')
    expect(seriesTopic('2027-02-07')!.slug).toBe('horse')
    const days = everyDay('2027-01-24', '2027-02-20')
    const animalDays = days
      .map((date) => ({ date, t: seriesTopic(date)! }))
      .filter((x) => x.t.slug !== 'all')
    for (const a of animalDays) {
      for (const b of animalDays) {
        const gap = Math.round((Date.parse(b.date) - Date.parse(a.date)) / 86_400_000)
        if (gap <= 0 || gap >= SIMILAR_DAYS) continue
        expect(b.t.slug, `${a.date} ${a.t.series} vs ${b.date} ${b.t.series}`).not.toBe(a.t.slug)
      }
    }
    // 오프셋 뒤에도 12일 주기 그대로 — 2/7 Horse 의 다음 Horse 는 2/19.
    expect(seriesTopic('2027-02-19')!.slug).toBe('horse')
  })

  it('every series frame says what the YouTube link really opens (y2027: the free 2027 preview; week12: a daily reading)', () => {
    // 2026-12 리뷰: 12띠 한눈에·입춘·설 틀엔 링크 약속 줄이 없었다. 성장 계획 #2(2026-12-18): y2027 은 /2027.
    for (const date of ['2026-12-21', '2027-02-08']) {
      const t = seriesTopic(date)!
      expect(t.series, date).toBe('week12')
      expect(t.slug, date).toBe('all')
      expect(t.subject.ctaPath).toBe('/fortune')
      expect(t.angleEn, date).toContain(
        'The YouTube link opens free daily readings for all 12 animals, not a week view or a 2027 forecast: never promise more than that at the link.'
      )
    }
    for (const date of ['2026-12-26', '2027-01-15', '2027-02-03', '2027-02-06']) {
      const t = seriesTopic(date)!
      expect(t.series, date).toBe('y2027')
      expect(t.subject.ctaPath, date).toBe('/2027')
      expect(t.angleEn, date).toContain(
        "The YouTube link opens a free 2027 preview made from the reader's own birth date"
      )
      expect(t.angleEn, date).toContain('never mention a price')
      expect(t.angleEn, date).not.toContain('daily reading')
    }
    expect(seriesTopic('2027-02-09')!.angleEn).toContain(
      'The YouTube link opens a free daily reading for this animal'
    )
  })

  it('week-ahead day lines keep the weekday, date and plain reason; no other animal, no hanja, the Saju term optional', () => {
    // 2026-12 리뷰: 'Wood-Ox day (乙丑), six harmony (yukhap)' — 쥐 글에 소·말의 날이 이름 붙고
    // (용 글엔 'Metal-Monkey day … three harmony' = 용·원숭이 궁합), 틀은 관계 이름을 그대로 쓰라 했다.
    expect(seriesTopic('2026-12-17')!.subject.keywordsEn.slice(1)).toEqual([
      'Best day: Thu Dec 17, a Wood day: asks, talks and teamwork land well (optional Saju term: six harmony, yukhap)',
      'Careful day: Tue Dec 22, a Metal day: keep plans simple and flexible (optional Saju term: a direct clash, chung)',
    ])
    const animalRe =
      /\b(Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Sheep|Monkey|Rooster|Dog|Pig)\b/g
    let checked = 0
    for (const date of everyDay('2026-12-17', '2027-03-31')) {
      const t = seriesTopic(date)!
      if (t.series !== 'week12' || t.slug === 'all') continue
      const own = animalNameEn(getAnimalBySlug(t.slug)!)
      for (const line of t.subject.keywordsEn.filter((k) => /^(Best|Careful) day: /.test(k))) {
        checked += 1
        expect(line, date).toMatch(
          /^(Best|Careful) day: (Mon|Tue|Wed|Thu|Fri|Sat|Sun) [A-Z][a-z]{2} \d{1,2}, an? (Wood|Fire|Earth|Metal|Water) day: [a-z]/
        )
        expect(line, date).not.toMatch(/[\u4e00-\u9fff]/)
        expect(line, date).not.toMatch(/\b(Wood|Fire|Earth|Metal|Water)-\w+ day\b/)
        expect(line, date).not.toMatch(/with your sign/)
        for (const m of line.matchAll(animalRe)) expect(m[1], `${date}: ${line}`).toBe(own)
        // 로마자 용어(chung·samhap…)는 "optional Saju term:" 뒤에만.
        const [main] = line.split(' (optional Saju term: ')
        expect(main, date).not.toMatch(/\b(chung|hyeong|hae|pa|yukhap|samhap)\b/)
      }
    }
    expect(checked).toBeGreaterThan(100)
    const frame = seriesTopic('2027-02-09')!.angleEn
    expect(frame).not.toContain('relation names')
    expect(frame).toContain(
      'An "optional Saju term" in the details may be named once in the whole post, or left out: use at most one romanized term in the whole post (Ipchun counts as one) and say what it means in plain words.'
    )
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
      // 링크 대상: y2027 은 /2027(무료 미리보기), week12 는 /fortune 또는 /fortune/<엔진 slug>.
      const p = s.ctaPath!
      if (t!.series === 'y2027') expect(p, date).toBe('/2027')
      else {
        expect(p === '/fortune' || /^\/fortune\/[a-z]+$/.test(p), `${date}: ${p}`).toBe(true)
        if (p !== '/fortune') expect(getAnimalBySlug(p.split('/')[2]), p).not.toBeNull()
      }
      for (const tag of s.tagsEn ?? []) expect(tag).toMatch(/^#[a-z]+$/)
    }
    expect(existsSync(path.join(process.cwd(), 'src/app/fortune/[animal]/page.tsx'))).toBe(true)
    expect(existsSync(path.join(process.cwd(), 'src/app/fortune/page.tsx'))).toBe(true)
    expect(existsSync(path.join(process.cwd(), 'src/app/2027/page.tsx'))).toBe(true)
  })

  it('week-ahead details never say "today", careful days skip holidays (US + Seollal), no fear/money/health/pair words', () => {
    let careful = 0
    for (const date of days) {
      const t = seriesTopic(date)!
      const kw = t.subject.keywordsEn
      const text = kw.join('\n')
      expect(copySafetyHits(text), date).toEqual([])
      expect(text, date).not.toMatch(
        /\b(pair|pairing|duo|match|soulmate|compatib\w*|excellent|caution|take-care)\b/i
      )
      if (t.series !== 'week12') continue
      expect(text, date).not.toMatch(/\btoday\b|\btonight\b/i)
      const c = kw.find((k) => k.startsWith('Careful day: '))
      const m = c && /^Careful day: \w{3} (\w{3}) (\d+),/.exec(c)
      if (!m) continue
      careful += 1
      const month = { Dec: '12', Jan: '01', Feb: '02', Mar: '03', Apr: '04' }[m[1]]!
      const iso = `${m[1] === 'Dec' ? '2026' : '2027'}-${month}-${m[2].padStart(2, '0')}`
      expect(holidayNameEn(iso), `${date}: ${c}`).toBeNull()
    }
    expect(careful).toBeGreaterThan(20)
  })

  it('no two series days within 7 days share two engine sentences (names, dates and hanja masked)', () => {
    const mask = (s: string) =>
      s
        .replace(
          /\b(Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig|Sheep)\b/g,
          'X'
        )
        .replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) [A-Z][a-z]{2} \d+/g, 'D')
        .replace(/[\u4e00-\u9fff]+/g, 'H')
        .replace(/\b\d{4}\b/g, 'Y')
        .replace(/\d+ days? away/g, 'N days away')
        .replace(/(Wood|Fire|Earth|Metal|Water)-X day/g, 'E-X day')
        .replace(/\ban? (Wood|Fire|Earth|Metal|Water) day\b/g, 'an E day')
    const lines = days.map((d) =>
      seriesTopic(d)!
        .subject.keywordsEn.map(mask)
        .filter((l) => !/^Y is the Fire X year|Ipchun|Lunar New Year|born Y/.test(l))
    )
    for (let i = 0; i < days.length; i++) {
      for (let j = i + 1; j < Math.min(days.length, i + 7); j++) {
        const shared = lines[i].filter((l) => lines[j].includes(l))
        expect(shared.length, `${days[i]} ~ ${days[j]}: ${shared.join(' | ')}`).toBeLessThan(2)
      }
    }
  })

  it('"Sheep" appears only on the Goat\'s own days and the fixed posts', () => {
    for (const date of days) {
      const t = seriesTopic(date)!
      if (!t.subject.keywordsEn.some((k) => /Sheep/.test(k))) continue
      expect(t.slug === 'sheep' || t.slug === 'all', date).toBe(true)
    }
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
