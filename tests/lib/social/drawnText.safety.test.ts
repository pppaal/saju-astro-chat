import { describe, it, expect } from 'vitest'

import { drawnForms, drawnLine } from '@/lib/social/drawnText'
import { bannedHits, copySafetyHits, oneAnimalTexts } from '@/lib/social/publicTextRules'
import { textProblem } from '@/lib/social/visualText'
import { requestText } from '@/lib/social/cardDesign/ink/request'
import { socialCardImageUrl } from '@/lib/social/cardImageUrl'
import MAIN_FLAGGED from './copySafety.mainParity.json'

// 검사는 '쓴 글'만이 아니라 '그려지는 글'도 본다(r7). ink 카드는 그리기 전에 이모지·제로폭 공백을 띄어
// 쓰고, 보이지 않는 글자·태그·첫머리 대시를 빼고, 줄바꿈을 접고, 폰트에 없는 글자를 떨군다. 띠 한 마리
// 규칙은 후크의 절을 잘라 낸다. 원문 검사를 지난 글이 그 과정에서 돈 약속·겁주기 문장이 되면 안 된다.
const ROWS = MAIN_FLAGGED as Array<{ text: string; main: string[] }>
const unsafe = (s: string) =>
  copySafetyHits(s, { field: true }).length > 0 || bannedHits(s, { field: true }).length > 0

describe('drawnText — the card and the check read the same drawn line', () => {
  it('requestText is drawnLine with a length cap', () => {
    for (const s of [
      'Rest today 😴 then plan the week ahead',
      '#MondayMotivation Rest today',
      '— -5° outside',
      'Re\u00adst to\u200dday',
      'Rest\u200btoday',
      'Your #1 rule today: #saju says rest, then act',
      'line one\nline\ttwo\u00a0three',
    ]) {
      expect(requestText(s, 10_000)).toBe(drawnLine(s))
    }
  })

  it('plain one-line copy has no other drawn form (checked once)', () => {
    expect(drawnForms('Rats, rest today and plan tomorrow.')).toEqual([])
    expect(drawnForms('Line one.\nLine two.')).toEqual([])
  })
})

describe('copySafetyHits — what the card draws is checked too', () => {
  it('r7 verifier: invisible marks and emoji between words no longer hide a money promise', () => {
    for (const s of [
      'Money\u200bis\u200bcoming, Rats.',
      'Rats get\u200brich this week.',
      'Money\u{1F642}is\u{1F642}coming, Rats.',
      'jack\u2060pot week, Rats',
      'Rats: wind\u00adfall Friday',
      'The stars bring\u200byou a bonus.',
    ]) {
      expect(copySafetyHits(requestText(s, 140))).toContain('money_promise')
      expect(copySafetyHits(s)).toContain('money_promise')
    }
  })

  it('a tag, a leading dash or a line break that the card drops cannot hide the sentence', () => {
    // "#Myth:" is a sentence-final tag: the card drops it and prints the scare line alone. (Visual
    // texts reject any tag first; a hook goes to the card with its tags.)
    const hook = { field: true }
    expect(
      copySafetyHits('#Myth: the Tower means a crisis is coming. Fact: it means change.', hook)
    ).toContain('fear')
    expect(copySafetyHits('Rats buy gold #not.', hook)).toContain('money_promise')
    expect(textProblem("- Like this if you're a Dragon.")).toBe('unsafe:engagement_bait')
    // a hook with line breaks is one line on the card
    expect(
      copySafetyHits('A\ncrisis\nis\ncoming\nfor\nSnake-year\npeople.', { field: true })
    ).toContain('fear')
    expect(textProblem('A financial\u00a0breakthrough\u00a0is near.')).toBe('unsafe:money_promise')
  })

  it('property: every sentence main flags stays flagged however it is disguised for the card', () => {
    const midWord = (t: string, mark: string) =>
      t.replace(/\b([A-Za-z]{2})([A-Za-z]{2,})\b/g, (_m, a: string, b: string) => `${a}${mark}${b}`)
    const disguises: Array<[string, (t: string) => string]> = [
      ['zero-width space for every space', (t) => t.replace(/ /g, '\u200b')],
      ['emoji for every space', (t) => t.replace(/ /g, '\u{1F642}')],
      ['control character for every space', (t) => t.replace(/ /g, '\u0007')],
      ['line break for every space', (t) => t.replace(/ /g, '\n')],
      ['no-break space for every space', (t) => t.replace(/ /g, '\u00a0')],
      ['word joiner inside words', (t) => midWord(t, '\u2060')],
      ['soft hyphen inside words', (t) => midWord(t, '\u00ad')],
      ['joiner inside words', (t) => midWord(t, '\u200d')],
      ['variation selector inside words', (t) => midWord(t, '\ufe0f')],
      ['undrawable star inside words', (t) => midWord(t, '\u2605')],
    ]
    // a row flagged for its emoji ("Drop a 🐯 if this is you.") is not the same sentence once the card
    // drops the emoji: those rows are left out
    const rows = ROWS.filter(({ text }) => !/\p{Extended_Pictographic}/u.test(text))
    expect(rows.length).toBeGreaterThan(500)
    const missed: string[] = []
    for (const [name, disguise] of disguises) {
      for (const { text } of rows) {
        const x = disguise(text)
        if (copySafetyHits(x, { field: true }).length === 0) missed.push(`${name}: ${text}`)
      }
    }
    expect(missed).toEqual([])
  })
})

describe('oneAnimalTexts — a cut clause is checked again', () => {
  // r7 verifier: the whole hook passed, the cut headline was a money promise or a scare line.
  const GAPS: Array<[string, string]> = [
    ['rat', 'Rats should buy gold and Horses should wait.'],
    ['rat', 'Rats buy gold but Horses buy time.'],
    ['rat', 'Rats: invest in gold and let Horses rest.'],
    ['ox', 'The Ox should buy gold and the Goat should rest.'],
    ['tiger', 'Tigers buy gold bars but Monkeys save.'],
    ['rat', 'Rats, not everyone makes it through and Horses carry the load.'],
  ]

  it('the cut text is dropped and the card falls back to the title', () => {
    for (const [animal, hook] of GAPS) {
      expect(oneAnimalTexts([hook], animal)).toEqual([''])
      const title = `${animal[0].toUpperCase()}${animal.slice(1)} · Wood day`
      const url = socialCardImageUrl({
        category: 'zodiac',
        title,
        hook,
        locale: 'en',
        ink: { art: `animal:${animal}:wood` },
      })
      expect(new URLSearchParams(url.split('?')[1]).get('h')).toBe(title)
    }
  })

  it('a safe cut is kept as before', () => {
    expect(oneAnimalTexts(['Rats shine today, Horses go slow.'], 'rat')).toEqual([
      'Rats shine today',
    ])
    expect(
      oneAnimalTexts(['Rats, ask for that favor today and Horses should wait.'], 'rat')
    ).toEqual(['Rats, ask for that favor today'])
  })

  it('property: over the corpus in three hook shapes, a cut is empty or passes every check', () => {
    const shapes: Array<(c: string) => string> = [
      (c) => `Rats, ${c} and Horses should wait.`,
      (c) => `Rats ${c}, but Horses rest.`,
      (c) => `${c}, Rats; Horses take it slow.`,
    ]
    const bad: string[] = []
    for (const { text } of ROWS) {
      const c = text.replace(/[.!?]+["'’”)]*\s*$/, '')
      const lc = c.charAt(0).toLowerCase() + c.slice(1)
      for (const shape of shapes) {
        const hook = shape(lc)
        const [cut] = oneAnimalTexts([hook], 'rat')
        if (cut && cut !== hook && unsafe(cut)) bad.push(`${hook} -> ${cut}`)
      }
    }
    expect(bad).toEqual([])
  })
})
