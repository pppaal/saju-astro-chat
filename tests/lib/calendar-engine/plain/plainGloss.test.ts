/**
 * 화면 풀이(plainGloss) — 엔진 글 → 보이는 글, 뜻은 같게(build plan r2 §3.2).
 *
 *  - 표의 줄마다 한 예(엔진 글 → 보이는 글).
 *  - 두 번 불러도 같다(idempotent).
 *  - KO 는 그대로(glossKo · gloss(…, 'ko')).
 *  - 바꾼 짝을 onMatch 로 알린다(진짜 엔진 글 짝 표는 plainGloss.real.node.test.ts).
 *  - 남는 말(residue)이 없다 — 체계 이름 · 크기 말 · 'your chart' · 'your Mars' · 'birth-year Pig'.
 */
import { describe, expect, it } from 'vitest'
import {
  GLOSS_RULES,
  gloss,
  glossEn,
  glossKo,
  tagGlossEn,
  zoneLabel,
} from '@/lib/calendar-engine/plain/plainGloss'
import { glossEn as reExported } from '@/lib/calendar-engine/plain/plainWords'

/** 엔진 글 → 보이는 글(표 §3.2 의 줄마다). */
const CASES: Array<[string, string]> = [
  // system name
  ['In saju, the day is quiet.', 'In Korean astrology, the day is quiet.'],
  [
    'In saju, X is a big lift; in astrology, Y adds a small pull.',
    'In Korean astrology, X lifts the day a lot; in Western astrology, Y slows the day a little.',
  ],
  [
    'In astrology, the planets add a medium lift.',
    'In Western astrology, the planets lift the day somewhat.',
  ],
  ['It is a saju marker.', 'It is a Korean-astrology marker.'],
  [
    'A saju combination pattern: your skills help you handle pressure',
    'A Korean-astrology combination pattern: your skills help you handle pressure',
  ],
  // almanac row names (reason tag + system name)
  ['Saju · big lift', 'Korean astrology · lifts a lot'],
  ['Astrology · small pull', 'Western astrology · slows a little'],
  ['Saju · medium pull', 'Korean astrology · slows somewhat'],
  ['Saju · lift and pull', 'Korean astrology · lifts and slows'],
  ['Saju month', 'Korean-astrology month'],
  [
    'A saju sign (Charm day) lines up with Venus',
    'A Korean-astrology sign (Charm day) lines up with Venus',
  ],
  [
    'Charm day (saju) and Venus (planets), active on the same day',
    'Charm day (Korean astrology) and Venus (Western astrology), active on the same day',
  ],
  ['Saju month · Dec 7 on', 'Korean-astrology month · Dec 7 on'],
  [
    'In saju, a saju cycle phase is a medium pull.',
    'In Korean astrology, a Korean-astrology cycle phase slows the day somewhat.',
  ],
  [
    "In saju's twelve-step life cycle, ready to reset",
    "In Korean astrology's twelve-step life cycle, ready to reset",
  ],
  [
    'In saju your core Metal stands for you',
    'In Korean astrology your core element (Metal) stands for you',
  ],
  [
    'About 9 of 10 parts saju, 1 part astrology.',
    'About 9 of 10 parts Korean astrology, 1 part Western astrology.',
  ],
  ['All 10 parts from saju.', 'All 10 parts from Korean astrology.'],
  ["Saju's lifts and pulls were close.", "Korean astrology's lifts and slow-downs were close."],
  [
    "The planets were quiet, so astrology's share is small.",
    "The planets were quiet, so Western astrology's share is small.",
  ],
  ['The astrology part is small.', 'The Western astrology part is small.'],
  ['A new saju month starts.', 'A new Korean-astrology month starts.'],
  ['the start of a new saju month', 'the start of a new Korean-astrology month'],
  ['one of the strongest pulls in saju', 'one of the strongest slow-downs in Korean astrology'],
  // lift / pull size
  ['the day is a big lift', 'the day lifts the day a lot'],
  ['two windows are a medium pull', 'two windows slow the day somewhat'],
  ['the Moon adds a small lift', 'the Moon lifts the day a little'],
  ['the planets add a big pull', 'the planets slow the day a lot'],
  ['the clash is a push and pull', 'the clash both lifts and slows the day'],
  ['the planets add a push and pull', 'the planets both lift and slow the day'],
  // pull -> slow
  [
    'Lifts and pulls both showed up, but the pulls were bigger, so they pulled it down.',
    'Lifts and slow-downs both showed up, but the slow-downs were bigger, so they slowed it.',
  ],
  ['Big lifts and big pulls.', 'Big lifts and big slow-downs.'],
  [
    'The pulls were bigger and pulled the day down.',
    'The slow-downs were bigger and slowed the day.',
  ],
  ["so astrology's pulls count less", "so Western astrology's slow-downs count less"],
  // saju element
  ["the day's Fire supports you", "the day's element (Fire) supports you"],
  ["the day's Water element feeds", "the day's element (Water) feeds"],
  ['a Metal day', 'a Metal-element day'],
  ['it feeds your core Metal', 'it feeds your core element (Metal)'],
  ['Your Metal is in its season', 'Your core element (Metal) is in its season'],
  ["your birth month's Water", "your birth month's element (Water)"],
  ['the Wood built up', 'the Wood element built up'],
  ['the Water of your chart', 'the Water element of your birth chart'],
  ['the Metal in your birth day', 'the Metal element in your birth day'],
  ['things that build Fire', 'things that build the Fire element'],
  // day animal
  ['Dog day', "The day's animal (Dog)"],
  [
    'the Ox day set against your birth-day Goat',
    "the day's animal (Ox) set against your birth-day animal (Goat)",
  ],
  ['The Ox day clashes', "The day's animal (Ox) clashes"],
  ["the Ox day's Water", "the Water in the day's animal (Ox)"],
  ["The Dog's Earth helps", "The Earth in the day's animal (Dog) helps"],
  ['The Rooster gives you', "The day's animal (Rooster) gives you"],
  // birth-pillar animal
  ['your birth-month Tiger', 'your birth-month animal (Tiger)'],
  ['Your birth-hour Rabbit', 'Your birth-hour animal (Rabbit)'],
  // birth-year animal (no lunar animal known → the safe form)
  ['your birth-year Pig', 'your birth-year animal (Pig)'],
  // pillar area
  ['your birth-day Pig (home and family)', 'your birth-day animal (Pig: home and family)'],
  // natal planet
  ['the Moon touching your Mars', "the Moon touching Mars's place in your birth chart"],
  ['Venus near your birth Sun', "Venus near the Sun's place in your birth chart"],
  ['Your Jupiter is lit', "Jupiter's place in your birth chart is lit"],
  ['your Moon sign stays', 'your Moon sign stays'],
  [
    'Your Saturn stands for duty and work.',
    'In your birth chart, Saturn stands for duty and work.',
  ],
  [
    'Your Sun stands for you and your energy.',
    'In your birth chart, the Sun stands for you and your energy.',
  ],
  // chart · standoff
  ['It helps your chart.', 'It helps your birth chart.'],
  ['a standoff with your birth-day Ox', 'a clash with your birth-day animal (Ox)'],
  // time zone
  ['Full Moon at 3:41 PM Chicago time', 'Full Moon at 3:41 PM US Central time'],
  ['at 9 AM Los Angeles time', 'at 9 AM US Pacific time'],
  ['at 9 AM Seoul time', 'at 9 AM Seoul time'],
]

describe('glossEn — engine text to shown text, same meaning', () => {
  it.each(CASES)('%s', (engine, shown) => {
    expect(glossEn(engine)).toBe(shown)
  })

  it('is idempotent', () => {
    for (const [engine] of CASES) {
      const once = glossEn(engine)
      expect(glossEn(once), engine).toBe(once)
    }
  })

  it('reports every changed pair through onMatch, and nothing when nothing changes', () => {
    const seen: Array<[string, string, string]> = []
    const out = glossEn('In saju, your birth-day Goat is a big pull.', {
      onMatch: (rule, engine, shown) => seen.push([rule, engine, shown]),
    })
    expect(out).toBe('In Korean astrology, your birth-day animal (Goat) slows the day a lot.')
    expect(seen).toEqual([
      ['birth-pillar animal', 'your birth-day Goat', 'your birth-day animal (Goat)'],
      ['lift / pull size', 'is a big pull', 'slows the day a lot'],
      ['system name', 'In saju', 'In Korean astrology'],
    ])
    const none: string[] = []
    glossEn('Starting something new', { onMatch: (r) => none.push(r) })
    expect(none).toEqual([])
  })

  it('leaves no engine residue in the shown text', () => {
    const RESIDUE = [
      /\bsaju\b/,
      /\bastrology\b(?<!Korean astrology)(?<!Korean-astrology)(?<!Western astrology)/,
      /\bpush and pull\b/,
      /\b(?:big|medium|small) (?:lift|pull)\b/,
      /\bpull(?:s|ed)? (?:the day |it )?down\b/,
      /\bbirth-year (?:Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig)\b/,
      /\byour (?:birth )?(?:Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Chiron)\b(?! sign)/,
      /\byour chart\b/,
    ]
    for (const [engine] of CASES) {
      const shown = glossEn(engine)
      for (const re of RESIDUE) expect(re.test(shown), `${re} in "${shown}"`).toBe(false)
    }
  })

  it('every rule has a name and a global pattern', () => {
    expect(GLOSS_RULES.length).toBeGreaterThan(30)
    for (const r of GLOSS_RULES) {
      expect(r.rule).toMatch(/\w/)
      expect(r.pattern.flags).toContain('g')
    }
  })
})

describe('KO is untouched (the gloss list is English only)', () => {
  const KO = [
    '사주에서는 일진 소가 내 일지 양과 맞서 크게 내려요; 점성에서는 달이 내 화성과 어긋나 조금 내려요.',
    '오늘은 사주와 점성 모두 일 이야기를 꺼내요. 일이 시작되다 멈출 수 있어요.',
    'your chart is a big pull',
  ]
  it('glossKo is the identity, and gloss(…, "ko") returns KO text byte-identical', () => {
    for (const t of KO) {
      expect(glossKo(t)).toBe(t)
      expect(gloss(t, 'ko')).toBe(t)
    }
  })
  it('gloss(…, "en") is glossEn, and plainWords re-exports it', () => {
    expect(gloss('your chart', 'en')).toBe('your birth chart')
    expect(reExported).toBe(glossEn)
  })
})

describe('labels', () => {
  it('reason tags read as verbs', () => {
    expect(tagGlossEn({ size: 'big', dir: 'lift' })).toBe('lifts a lot')
    expect(tagGlossEn({ size: 'medium', dir: 'pull' })).toBe('slows somewhat')
    expect(tagGlossEn({ size: 'small', dir: 'pull' })).toBe('slows a little')
    expect(tagGlossEn({ size: null, dir: 'mix' })).toBe('lifts and slows')
  })
  it('US zones read as regions in English; other zones and KO keep the city', () => {
    expect(zoneLabel('Chicago', 'en')).toBe('US Central')
    expect(zoneLabel('New York', 'en')).toBe('US Eastern')
    expect(zoneLabel('Phoenix', 'en')).toBe('Phoenix')
    expect(zoneLabel('Seoul', 'en')).toBe('Seoul')
    expect(zoneLabel('Chicago', 'ko')).toBe('Chicago')
  })
})
