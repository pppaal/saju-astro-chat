import { describe, expect, it } from 'vitest'
import { curly } from '@/lib/tarot/table/quotes'
import { parseTableReading } from '@/lib/tarot/table/stream'
import { READING_JSON } from '../../../fixtures/tarotTable'

describe('the reader’s quotation marks', () => {
  it.each([
    ["You don't have to. It's the boss's call.", 'You don’t have to. It’s the boss’s call.'],
    ["'No' is an answer", '‘No’ is an answer'],
    ['She said \'go\', and ("maybe") went', 'She said ‘go’, and (“maybe”) went'],
    ["Tell 'em about the '90s", 'Tell ’em about the ’90s'],
    ["카드가 '멈춤'이라고 해요", '카드가 ‘멈춤’이라고 해요'],
    ['It’s already “curly”', 'It’s already “curly”'],
    ["Don'", 'Don’'],
  ])('%s', (straight, curved) => {
    expect(curly(straight)).toBe(curved)
    expect(curly(straight)).toHaveLength(straight.length)
  })

  it('are curved everywhere, and the words that point at the picture still match', () => {
    const cards = READING_JSON.cards.map((card) => ({
      ...card,
      interpretation: "He can't see. It's the load he's holding.",
      looks: [{ spot: 'load', words: "It's the load" }],
    }))
    const opening = "You're not stuck."
    const raw = JSON.stringify({ ...READING_JSON, cards, opening })
    const reading = parseTableReading(raw, cards.length)
    expect(reading?.answer.opening).toBe('You’re not stuck.')
    const [first] = reading?.cards ?? []
    expect(first.interpretation).toBe('He can’t see. It’s the load he’s holding.')
    expect(first.interpretation).toContain(first.looks[0].words)
  })
})
