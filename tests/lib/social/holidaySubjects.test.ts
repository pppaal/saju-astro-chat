import { describe, it, expect, vi } from 'vitest'

// 학습 루프 모듈은 소재 조립과 무관 — import 체인만 끊는다.
vi.mock('@/lib/social/learn', () => ({
  getPlaybook: vi.fn(async () => null),
  renderPlaybookBlock: vi.fn(() => ''),
}))

import {
  HOLIDAY_TAROT_REDRAWS,
  ZODIAC_HOLIDAY_ANGLE_EN,
  buildPrompt,
  isHeavyTarotDraw,
  subjectFor,
} from '@/lib/social/generateDrafts'
import { buildJudgeUserPrompt, buildJudgeUserPromptV2 } from '@/lib/social/draftJudge'
import { holidayJudgeLineEn, holidayNameEn } from '@/lib/social/holidays'
import { addDays } from '@/lib/social/series'
import { cardSlug } from '@/lib/tarot/cardPages'

// 2026-12 시리즈 리뷰 (social4 reviews[1] #3·#7): 공휴일의 정규 띠운세·타로 슬롯과 띠 이름.
// 엔진 판정은 그대로 — 공휴일에 *무엇을 소재로 내보내는가* 와 소셜 이름(Goat)만 바뀐다.

const CTA = 'https://destinypal.com/fortune'

/** 2026-12-17 ~ 2027-12-31 의 공휴일 (미국 공휴일 + 한국 설날, 시리즈 창 전체). */
function holidays(): string[] {
  const out: string[] = []
  for (let d = '2026-12-17'; d <= '2027-12-31'; d = addDays(d, 1)) if (holidayNameEn(d)) out.push(d)
  return out
}

describe('US holidays: the regular zodiac slot names no caution animal', () => {
  it('every holiday subject is best-only: title, details, tag and angle', () => {
    const days = holidays()
    expect(days.length).toBeGreaterThanOrEqual(20)
    // 2026-12 검증 리뷰: 움직이는 공휴일·부활절·한국 설날도 조심할 띠가 없다.
    for (const d of [
      '2027-01-18',
      '2027-02-07',
      '2027-02-15',
      '2027-03-28',
      '2027-05-31',
      '2027-09-06',
    ]) {
      expect(days, d).toContain(d)
    }
    for (const d of days) {
      const z = subjectFor('zodiac', d)
      // 카드 제목 = subject.nameEn — 'Ox rising (Wood day)' 처럼 조심할 띠가 없다.
      expect(z.nameEn, d).toMatch(/^[A-Z][a-z]+ rising \((?:Wood|Fire|Earth|Metal|Water) day\)$/)
      expect(z.nameEn, d).not.toMatch(/caution/i)
      const details = z.keywordsEn.join('\n')
      expect(details, d).not.toMatch(
        /caution|closures?|moving around|collide|clash|take care|postpone/i
      )
      expect(z.keywordsEn).toHaveLength(3)
      expect(z.angleEn).toBe(ZODIAC_HOLIDAY_ANGLE_EN)
      expect(z.tagsEn).toHaveLength(1)
    }
  })

  it('the brief carries the matching best-only angle line, not "the one that should take care"', () => {
    // 2027-02-14: 엔진 최고 띠는 Ox 지만 그날 다음 7일 시리즈가 Ox 라 다음으로 좋은 Dragon.
    const z = subjectFor('zodiac', '2027-02-14')
    expect(z.nameEn).toBe('Dragon rising (Wood day)')
    const { userPrompt } = buildPrompt('en', 'zodiac', z, CTA, { angle: 'A', format: 'classic' })
    expect(userPrompt).toContain(`Content angle: ${ZODIAC_HOLIDAY_ANGLE_EN}`)
    expect(userPrompt).not.toContain('the one that should take care')
    expect(ZODIAC_HOLIDAY_ANGLE_EN).toContain('name no caution animal')
    // 각도는 예시 문장을 따옴표로 주지 않는다(모델이 그대로 옮긴다).
    expect(ZODIAC_HOLIDAY_ANGLE_EN).not.toMatch(/["“”]/)
  })

  it('ordinary days keep the best + caution pair and the category angle (no subject angle)', () => {
    const z = subjectFor('zodiac', '2026-12-09')
    expect(z.nameEn).toBe('Ox rising · Pig caution (Fire day)')
    expect(z.keywordsEn).toHaveLength(5)
    expect(z.angleEn).toBeUndefined()
    const { userPrompt } = buildPrompt('en', 'zodiac', z, CTA, { angle: 'A', format: 'classic' })
    expect(userPrompt).toContain('the one that should take care')
  })
})

describe('US holidays: tarot re-draws heavy cards deterministically', () => {
  it('Christmas and Lunar New Year no longer draw the Three of Swords', () => {
    for (const d of ['2026-12-25', '2027-02-06']) {
      const t = subjectFor('tarot', d)
      expect(t.nameEn, d).not.toContain('Three of Swords')
      expect(isHeavyTarotDraw(t.keywordsEn), d).toBe(false)
      // 결정론 — 같은 날은 같은 카드.
      expect(subjectFor('tarot', d)).toEqual(t)
    }
    // 섣달그믐 King of Cups 역방향(Emotional manipulation)·새해 Queen of Wands 역방향(Jealousy).
    expect(subjectFor('tarot', '2026-12-31').nameEn).not.toBe('King of Cups (reversed)')
    expect(subjectFor('tarot', '2027-01-01').nameEn).not.toBe('Queen of Wands (reversed)')
  })

  it('no holiday in the window gets a heavy card; the CTA follows the re-drawn card', () => {
    for (const d of holidays()) {
      const t = subjectFor('tarot', d)
      expect(isHeavyTarotDraw(t.keywordsEn), `${d} ${t.nameEn}`).toBe(false)
      expect(t.ctaPath).toBe(
        `/tarot/cards/${cardSlug(t.nameEn.replace(/ \((upright|reversed)\)$/, ''))}`
      )
    }
    expect(HOLIDAY_TAROT_REDRAWS).toBeGreaterThan(0)
  })

  it('ordinary days keep the legacy draw even when the card is heavy', () => {
    // 2026-12-25 와 같은 카드가 공휴일이 아닌 날에 나와도 그대로 (예전 카드 = 바이트 동일).
    let heavyOrdinary = 0
    for (let d = '2026-12-01'; d <= '2027-03-31'; d = addDays(d, 1)) {
      if (holidayNameEn(d)) continue
      if (isHeavyTarotDraw(subjectFor('tarot', d).keywordsEn)) heavyOrdinary += 1
    }
    expect(heavyOrdinary).toBeGreaterThan(0)
  })

  it('isHeavyTarotDraw: heartbreak, grief, betrayal, manipulation, jealousy, fear, martyrdom, burnout …', () => {
    expect(isHeavyTarotDraw(['Heartbreak', 'Sorrow'])).toBe(true)
    expect(isHeavyTarotDraw(['Emotional manipulation'])).toBe(true)
    expect(isHeavyTarotDraw(['Jealousy'])).toBe(true)
    expect(isHeavyTarotDraw(['Worry', 'Fear'])).toBe(true)
    // 2026-12 검증 리뷰: 2027 아버지의 날 Eight of Cups 역방향 · 독립기념일 Hanged Man 역방향.
    expect(isHeavyTarotDraw(['Fear of change', 'Staying in a bad situation', 'Stagnation'])).toBe(
      true
    )
    expect(isHeavyTarotDraw(['Delays', 'Resistance', 'Stalling', 'Indecision', 'Martyrdom'])).toBe(
      true
    )
    for (const k of [
      'Exhaustion',
      'Being attacked',
      'Burden',
      'Stress',
      'Burnout',
      'Inner turmoil',
      'Weakness',
      'Greed',
      'Financial instability',
      'Poor investment',
      'Co-dependency',
      'Emotional insecurity',
    ]) {
      expect(isHeavyTarotDraw([k]), k).toBe(true)
    }
    // 가벼운 쪽 — 두려움을 놓아 주는 것, 짐을 나누는 것.
    expect(isHeavyTarotDraw(['Release of fear', 'Clarity'])).toBe(false)
    expect(isHeavyTarotDraw(['Letting go', 'Delegating', 'Sharing the burden'])).toBe(false)
    expect(isHeavyTarotDraw(['Love', 'Harmony', 'Relationships'])).toBe(false)
  })

  it("2027 Father's Day and Independence Day no longer keep their heavy draws", () => {
    expect(subjectFor('tarot', '2027-06-20').nameEn).not.toBe('Eight of Cups (reversed)')
    expect(subjectFor('tarot', '2027-07-04').nameEn).not.toBe('The Hanged Man (reversed)')
  })
})

describe('the judge sees the date on a US holiday', () => {
  it('holidayJudgeLineEn names the date and the holiday; null on ordinary days', () => {
    expect(holidayJudgeLineEn('2026-12-25')).toContain('2026-12-25, Christmas Day in the US')
    expect(holidayJudgeLineEn('2026-12-25')).toContain('hard zero')
    expect(holidayJudgeLineEn('2026-12-16')).toBeNull()
  })

  it('both judge user prompts carry the line right after the subject; none on ordinary days', () => {
    const subject = subjectFor('zodiac', '2027-02-14')
    const note = holidayJudgeLineEn('2027-02-14')!
    for (const p of [
      buildJudgeUserPromptV2(subject, [], undefined, note),
      buildJudgeUserPrompt(subject, [], note),
    ]) {
      const lines = p.split('\n')
      expect(lines[lines.indexOf('</subject>') + 1]).toBe(note)
      expect(p).toContain("Valentine's Day")
    }
    expect(buildJudgeUserPromptV2(subject, [])).not.toContain('Date note')
    expect(buildJudgeUserPrompt(subject, [])).not.toContain('Date note')
  })
})

describe('the daily zodiac card names the day by its element only', () => {
  it('no day animal and no hanja in the English subject; the angle and system prompt say element only', () => {
    // 2026-12 검증 리뷰: 'Day pillar 乙丑' + "write the day pillar as Water-Snake day" 규칙이라 좋은
    // 글이 'Wood-Ox day (乙丑) … six harmony' for Rat 처럼 두 띠 궁합으로 읽혔다.
    const DAY_ANIMAL =
      /\b(?:Wood|Fire|Earth|Metal|Water)-(?:Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig)\b/
    for (let d = '2026-12-17'; d <= '2027-03-31'; d = addDays(d, 1)) {
      const z = subjectFor('zodiac', d)
      const text = [z.nameEn, ...z.keywordsEn].join('\n')
      expect(text, d).not.toMatch(/[\u4e00-\u9fff]/)
      expect(text, d).not.toMatch(DAY_ANIMAL)
      expect(text, d).not.toMatch(/day pillar/i)
      expect(z.keywordsEn[0], d).toMatch(
        /^Today is an? (?:Wood|Fire|Earth|Metal|Water) day in Korean astrology$/
      )
      const angle = z.angleEn ?? ''
      const { userPrompt, systemPrompt } = buildPrompt('en', 'zodiac', z, CTA, {
        angle: 'A',
        format: 'classic',
      })
      expect(userPrompt, d).toContain(
        'Name the day by its element only (a Wood day), never by an animal'
      )
      if (angle) expect(angle).toContain('never by an animal')
      expect(systemPrompt).toContain(
        'Zodiac-category posts are the exception: name the day by its element only'
      )
    }
    expect(subjectFor('zodiac', '2026-12-17').keywordsEn[0]).toBe(
      'Today is a Wood day in Korean astrology'
    )
    expect(subjectFor('zodiac', '2026-12-25').keywordsEn[0]).toBe(
      'Today is a Water day in Korean astrology'
    )
  })
})

describe('Goat, not Sheep, in the daily zodiac subject (the slug stays in URLs only)', () => {
  it('丑 / 卯 days name the Goat and tag #yearofthegoat', () => {
    // 2026-12-17 乙丑: Goat 가 조심할 띠(가장 잘 풀리는 Rat 은 그날 시리즈 띠라 Snake), 2026-12-19
    // 丁卯: Goat 가 가장 잘 풀리는 띠.
    const caution = subjectFor('zodiac', '2026-12-17')
    expect(caution.nameEn).toBe('Snake rising · Goat caution (Wood day)')
    const rising = subjectFor('zodiac', '2026-12-19')
    expect(rising.nameEn).toBe('Goat rising · Rooster caution (Fire day)')
    expect(rising.tagsEn).toEqual(['#yearofthegoat'])
    for (let d = '2026-12-17'; d <= '2027-03-31'; d = addDays(d, 1)) {
      const z = subjectFor('zodiac', d)
      const text = [z.nameEn, ...z.keywordsEn, ...(z.tagsEn ?? [])].join('\n')
      expect(text, d).not.toMatch(/sheep/i)
      expect(z.ctaPath).toBe('/fortune')
    }
  })
})

describe('2026-12-16 verify review 3 — holiday briefs and same-day animals', () => {
  it('a Metal-day holiday calendar brief drops "cutting ties"; ordinary Metal days keep it', () => {
    for (const d of ['2027-01-01', '2027-05-31', '2027-06-20']) {
      expect(holidayNameEn(d), d).not.toBeNull()
      const cal = subjectFor('calendar', d)
      const details = cal.keywordsEn.join('\n')
      expect(details, d).toContain('Metal day: good for deciding and finishing')
      expect(details, d).not.toMatch(/cutting ties/i)
      expect(cal.keywordsKo.join('\n'), d).not.toContain('끊어내기')
    }
    // 2027-01-11 庚子 — 공휴일이 아닌 금(金)일.
    expect(holidayNameEn('2027-01-11')).toBeNull()
    expect(subjectFor('calendar', '2027-01-11').keywordsEn.join('\n')).toContain(
      'Metal day: good for deciding, wrapping up, cutting ties'
    )
  })

  it('the holiday zodiac angle says "a holiday", not "a US holiday" (Seollal is a Korean holiday)', () => {
    expect(ZODIAC_HOLIDAY_ANGLE_EN).toContain('Today is a holiday:')
    expect(ZODIAC_HOLIDAY_ANGLE_EN).not.toContain('US holiday')
  })

  it("the regular zodiac card never names the same rising animal as that day's week-ahead series post", async () => {
    const { seriesTopic } = await import('@/lib/social/series')
    const { computeAllZodiacDaily } = await import('@/lib/fortune/zodiacDaily')
    let shifted = 0
    for (let d = '2026-12-17'; d <= '2027-12-31'; d = addDays(d, 1)) {
      const t = seriesTopic(d)
      if (!t || t.series !== 'week12' || t.slug === 'all') continue
      const rising = subjectFor('zodiac', d).nameEn.split(' rising')[0]
      const seriesAnimal = /^Week ahead for (\w+)-year people/.exec(t.subject.nameEn)![1]
      expect(rising, d).not.toBe(seriesAnimal)
      const all = computeAllZodiacDaily(new Date(`${d}T12:00:00+09:00`))
      const top = [...all].sort((a, b) => b.grade - a.grade)[0]
      if (top.animal.slug === t.slug) shifted += 1
    }
    // 엔진 최고 띠가 그날 시리즈 띠인 날(검증 리뷰: 24일)만 바뀐다.
    expect(shifted).toBe(24)
  })

  it('holiday tarot also re-draws low cards (disharmony, stagnation, feeling stuck, apathy, missed opportunity)', () => {
    expect(subjectFor('tarot', '2027-02-15').nameEn).not.toBe('Three of Pentacles (reversed)')
    expect(subjectFor('tarot', '2027-07-04').nameEn).not.toBe('Four of Cups (upright)')
    expect(subjectFor('tarot', '2027-12-25').nameEn).not.toBe('Knight of Pentacles (reversed)')
    for (const d of ['2027-02-15', '2027-07-04', '2027-12-25']) {
      const kw = subjectFor('tarot', d).keywordsEn.join(' ')
      expect(kw, d).not.toMatch(
        /disharmony|stagnation|stuck|apathy|boredom|disconnection|missed opportunit/i
      )
    }
  })

  it('2028 Lunar New Year (US Jan 26) is a holiday too, a day before Seollal (Jan 27)', () => {
    expect(holidayNameEn('2028-01-26')).toBe('Lunar New Year')
    expect(holidayNameEn('2028-01-27')).toBe('Seollal (Korean Lunar New Year)')
  })
})
