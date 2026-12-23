import { describe, expect, it } from 'vitest'
import { answerParts, sentencesOf, shareCards } from '@/lib/tarot/table/answerPage'
import { parseTableReading } from '@/lib/tarot/table/stream'
import type { TableAnswer } from '@/lib/tarot/table/types'
import { DRAWN, OLD_READING_TEXT, READING, READING_JSON } from '../../../fixtures/tarotTable'

const ANSWER = READING.answer as TableAnswer

describe('the answer page', () => {
  it('sets the words that join the cards apart from the answer itself', () => {
    const { thread, headline, body, act } = answerParts(ANSWER, 3)
    expect(headline).toBe(READING_JSON.headline)
    expect(thread).toEqual([
      'Ten of Wands can’t see past the load, and The Fool can’t see his feet.',
      'The Hermit is the one who can see where he’s going, and he only lights a few steps at a time.',
    ])
    expect(body).toEqual(['I’d look, and I’d do it before I was too tired to choose well.'])
    expect(act).toEqual({
      first: 'Write to one person whose work you’re curious about.',
      rest: 'This week, not someday.',
    })
  })

  it('never changes or drops a word', () => {
    const { thread, body } = answerParts(ANSWER, 3)
    expect([thread.join(' '), ...body].join('\n\n')).toBe(READING_JSON.overall)
  })

  it('has nothing to join for a single card, or when the reader wrote one paragraph', () => {
    expect(answerParts(ANSWER, 1).thread).toEqual([])
    expect(answerParts(ANSWER, 1).body).toHaveLength(2)
    expect(answerParts({ ...ANSWER, overall: 'Go. Slowly.' }, 3)).toMatchObject({
      thread: [],
      body: ['Go. Slowly.'],
    })
  })

  it('still reads a reading from before there was a headline', () => {
    const old = parseTableReading(OLD_READING_TEXT, 3)?.answer as TableAnswer
    expect(answerParts(old, 3)).toMatchObject({
      headline: 'One lantern',
      body: ['Staying is heavy and looking is safe.'],
      act: { first: 'Write to one person.', rest: '' },
    })
  })

  it('cuts sentences where a person would', () => {
    expect(sentencesOf('Call at 9 a.m. on Monday. “Then rest.” Good?')).toEqual([
      'Call at 9 a.m. on Monday.',
      '“Then rest.”',
      'Good?',
    ])
    expect(sentencesOf('오늘은 쉬어요. 내일 전화해요!')).toEqual([
      '오늘은 쉬어요.',
      '내일 전화해요!',
    ])
    expect(sentencesOf('')).toEqual([])
  })
})

describe('the cards to share', () => {
  it('starts with the card the reader’s line is about, in the order they lie on the page', () => {
    const { cards, first } = shareCards({ reading: READING, drawn: DRAWN }, [0, 2, 1])
    expect(cards.map(({ card }) => card.name)).toEqual(['Ten of Wands', 'The Hermit', 'The Fool'])
    expect(cards[first].card.name).toBe('The Hermit')
    expect(cards[first].lines).toEqual([READING_JSON.hook])
    expect(cards[0].lines).toEqual([READING_JSON.cards[0].title, READING_JSON.hook])
  })

  it('has none before there is an answer', () => {
    expect(shareCards({ reading: { ...READING, answer: null }, drawn: DRAWN }, [0])).toEqual({
      cards: [],
      first: 0,
    })
  })
})
