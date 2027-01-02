// The written cards: complete in both languages, true to the constants the code charges with, and plain.
import { describe, expect, it } from 'vitest'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS, signupQuestions } from '@/lib/config/signupBonus'
import { YEAR_REPORT_PRICE_CREDITS, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { FUNNEL_EVENT_SOURCE_RE } from '@/lib/metrics/funnelEventTypes'
import { CARD_NAME, CARDS } from '@/lib/sales/cards'
import { CARD_PLACES, CARDS_AT, FIRST_CARDS, VALUES_AT, type CardId } from '@/lib/sales/types'

const all = CARD_PLACES.flatMap((place) => [...CARDS_AT[place]] as CardId[])
const written = Object.entries(CARDS)
const words = written.flatMap(([id, card]) =>
  (['en', 'ko'] as const).map((locale) => ({ id, locale, goal: card.goal, ...card[locale] }))
)

describe('the written cards', () => {
  it('are all cards but the first of each place, and each has a name for the admin page', () => {
    const firsts: string[] = Object.values(FIRST_CARDS)
    expect(written.map(([id]) => id).sort()).toEqual(
      all.filter((id) => !firsts.includes(id)).sort()
    )
    expect(Object.keys(CARD_NAME).sort()).toEqual(Object.values(VALUES_AT).flat().sort())
    for (const place of CARD_PLACES) expect(CARDS_AT[place][0]).toBe(FIRST_CARDS[place])
  })

  it('have ids that the beacon takes as a label', () => {
    for (const id of all) expect(id).toMatch(FUNNEL_EVENT_SOURCE_RE)
  })

  it.each(words)('$id ($locale) is complete and short', ({ locale, ...card }) => {
    for (const part of [card.title, card.text, card.button, card.note, card.memberNote]) {
      expect(part.trim()).toBe(part)
      expect(part.length).toBeGreaterThan(2)
      expect(/[가-힣]/.test(part)).toBe(locale === 'ko')
    }
    expect(card.title.length).toBeLessThan(75)
    expect(card.text.length).toBeLessThan(140)
  })

  it.each(words)(
    '$id ($locale) pushes nobody and promises nothing',
    ({ title, text, button, note }) => {
      const said = `${title} ${text} ${button} ${note}`
      expect(said).not.toMatch(
        /hurry|only today|last chance|limited|now or never|discount|% off|sale|guarantee|will (?:find|get|meet)|unlock|secret/i
      )
      expect(said).not.toMatch(/마감|한정|마지막 기회|할인|서두르|반드시|무조건|운명|비밀/)
      expect(said).not.toMatch(/[!—]|\p{Extended_Pictographic}/u)
    }
  )

  it('offer the gift of a new account only to guests', () => {
    for (const card of words) {
      expect(card.memberNote).not.toMatch(/new account|sign in|가입|로그인/i)
    }
  })

  it('name the prices the code charges', () => {
    const numbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number)
    const { small, large, largeSpreadMinCards } = CREDIT_COSTS.tarotReading
    const three = 3 < largeSpreadMinCards ? small : large
    for (const { goal, locale, id, note, memberNote } of words) {
      if (goal === 'year') {
        for (const line of [note, memberNote]) {
          expect(numbers(line)).toEqual([YEAR_REPORT_TARGET_YEAR, YEAR_REPORT_PRICE_CREDITS])
        }
      } else if (id === 'daily_three') {
        expect(numbers(note)).toEqual([three, SIGNUP_BONUS_CREDITS])
        expect(numbers(memberNote)).toEqual([three])
      } else if (goal === 'cards') {
        expect(numbers(note).sort()).toEqual([small, large, SIGNUP_BONUS_CREDITS].sort())
        expect(numbers(memberNote)).toEqual([small, large])
      } else {
        const turn = goal === 'ask' ? CREDIT_COSTS.counselorTurn : CREDIT_COSTS.compatibilityTurn
        expect(numbers(note), `${id} ${locale}`).toEqual([signupQuestions(turn)])
        expect(numbers(memberNote)).toEqual([turn])
      }
    }
  })
})
