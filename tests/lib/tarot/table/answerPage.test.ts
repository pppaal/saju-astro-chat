import { describe, expect, it } from 'vitest'
import { answerParts, keptWords, shareCards } from '@/lib/tarot/table/answerPage'
import { parseTableReading } from '@/lib/tarot/table/stream'
import type { AskAnswer, TableAnswer } from '@/lib/tarot/table/types'
import {
  DRAWN,
  OLD_READING_TEXT,
  OPENING,
  READING,
  READING_JSON,
} from '../../../fixtures/tarotTable'

const ANSWER = READING.answer as TableAnswer
/** 여는 말이 없던 때의 리딩: 첫 문단이 카드들을 이었다. */
const BEFORE = { ...ANSWER, opening: '' }

describe('the answer page', () => {
  it('sets the first paragraph apart in a reading without an opening', () => {
    const { thread, body } = answerParts(BEFORE, 3)
    // 한 문단으로 읽힌다. 문장마다 줄을 바꾸면 목록처럼 보인다.
    expect(thread).toBe(
      'Ten of Wands can’t see past the load, and The Fool can’t see his feet. The Hermit is the one who can see where he’s going, and he only lights a few steps at a time.'
    )
    expect(body).toEqual(['I’d look, and I’d do it before I was too tired to choose well.'])
  })

  it('never changes or drops a word', () => {
    const { thread, body } = answerParts(BEFORE, 3)
    expect([thread, ...body].join('\n\n')).toBe(READING_JSON.overall)
  })

  it('has nothing to join for a single card, or when the reader wrote one paragraph', () => {
    expect(answerParts(BEFORE, 1).thread).toBe('')
    expect(answerParts(BEFORE, 1).body).toHaveLength(2)
    expect(answerParts({ ...BEFORE, overall: 'Go. Slowly.' }, 3)).toMatchObject({
      thread: '',
      body: ['Go. Slowly.'],
    })
  })

  it('still reads a reading from before there was an opening', () => {
    const old = parseTableReading(OLD_READING_TEXT, 3)?.answer as TableAnswer
    expect(answerParts(old, 3)).toMatchObject({
      headline: 'One lantern',
      body: ['Staying is heavy and looking is safe.'],
    })
  })

  it('does not say the answer again when it came first, unless it was not heard', () => {
    const paragraphs = READING_JSON.overall.split('\n\n')
    // 답은 이미 들었다. 남은 글은 한 가지 글씨로 이어진다.
    expect(answerParts(ANSWER, 3)).toEqual({ thread: '', headline: '', body: paragraphs })
    expect(answerParts(ANSWER, 3, false)).toMatchObject({
      thread: OPENING,
      headline: '',
      body: paragraphs,
    })
    // 여는 말이 없는 리딩은 들었든 아니든 같다.
    expect(answerParts(BEFORE, 3, false)).toEqual(answerParts(BEFORE, 3))
  })
})

describe('the kept page', () => {
  const kept = (opening: string, over: Partial<TableAnswer> = {}, heavy = false) =>
    keptWords({ ...ANSWER, opening, overall: 'Go on Monday.\n\nThen sleep.', ...over }, heavy)
  const REST =
    'There is a lot more to say about this, and the reader takes her time and says all of it at some length, right here.'

  it('is headed by the start of the answer, and gives the advice under it', () => {
    expect(kept(`Give him the dishwasher. ${REST} ${REST}\n\n${REST}`)).toEqual({
      headline: 'Give him the dishwasher.',
      body: ['Go on Monday.', 'Then sleep.'],
    })
    expect(
      kept('네, 못 하겠다고 해도 돼요. 대신 오늘 저녁 안에요.\n\n받는 쪽은 오늘 듣는 게 나아요.')
    ).toEqual({
      headline: '네, 못 하겠다고 해도 돼요. 대신 오늘 저녁 안에요.',
      body: ['Go on Monday.', 'Then sleep.'],
    })
  })

  it('is not headed by a greeting alone, and never by half a sentence', () => {
    expect(
      kept(`Hi Rosa. It starts when somebody notices you weren’t there. ${REST}`).headline
    ).toBe('Hi Rosa. It starts when somebody notices you weren’t there.')
    const long = `${REST.slice(0, -1)}, ${REST}`
    expect(kept(`${long} ${REST}`).headline).toBe(long)
    expect(kept('$31.50 an hour is fair pay for nights. Take it.').headline).toBe(
      '$31.50 an hour is fair pay for nights. Take it.'
    )
  })

  it('never leaves out where to find help', () => {
    const help = 'If it is ever more than that, call 1-800-799-7233.'
    expect(kept(`Tell her on Sunday. ${REST} ${REST}\n\n${help}`).body).toEqual([
      `${REST} ${REST}`,
      help,
      'Go on Monday.',
      'Then sleep.',
    ])
    // 리더가 카드를 내려놓았다. 무엇이 도움의 말인지 가려내려 하지 않고 다 둔다.
    expect(kept(`I am glad you told me. ${REST} ${REST}`, { ask: '' }).body).toHaveLength(3)
  })

  it('stays whole after a loss: the first sentence can be the one that hurts', () => {
    expect(kept(`I can’t speak for her. ${REST}`, {}, true).body[0]).toBe(REST)
  })

  it('reads an older page as before: the one line, and what the reader made of the cards', () => {
    expect(kept('')).toEqual({
      headline: READING_JSON.hook,
      body: ['Go on Monday.', 'Then sleep.'],
    })
  })
})

describe('the cards to share', () => {
  const NOTHING_TOLD = { drawn: DRAWN, told: null, readerLang: 'en' } as const

  it('starts with the card the reader’s line is about, in the order they lie on the page', () => {
    const { cards, first } = shareCards({ ...NOTHING_TOLD, reading: READING }, [0, 2, 1])
    expect(cards.map(({ card }) => card.name)).toEqual(['Ten of Wands', 'The Hermit', 'The Fool'])
    expect(cards[first].card.name).toBe('The Hermit')
    for (const { lines } of cards) expect(lines).toEqual([READING_JSON.hook])
  })

  it('never falls back on the opening, which says what they came with', () => {
    const opening = 'Money is tight, and a secret makes it tighter.'
    const reading = { ...READING, answer: { ...ANSWER, opening, hook: '' } }
    const { cards, first } = shareCards({ ...NOTHING_TOLD, reading }, [0, 1, 2])
    expect(first).toBe(0)
    expect(JSON.stringify(cards)).not.toContain('secret')
    expect(cards[0].lines).toEqual([])
  })

  // 실제 답에서 나온 줄들. "Nervous" 는 카드를 뽑기 전에 리더에게만 한 말이다.
  it.each([
    ['en', 'outcome.feel', 'nervous', 'Nervous and capable can sit together'],
    ['ko', 'stayOrGo.lean', 'scared', '겁나도 내 말은 또렷하게'],
  ] as const)(
    'leaves out a line that repeats what they told the reader (%s)',
    (readerLang, askId, optionId, hook) => {
      const reading = { ...READING, answer: { ...ANSWER, hook } }
      const lines = (told: AskAnswer | null) =>
        shareCards({ drawn: DRAWN, readerLang, reading, told }, [0, 1, 2]).cards.map(
          (card) => card.lines
        )
      expect(lines(null)).toEqual([[hook], [hook], [hook]])
      expect(lines({ kind: 'option', askId, optionId })).toEqual([[], [], []])
      expect(lines({ kind: 'own', askId, text: hook })).toEqual([[], [], []])
    }
  )

  it('has none before there is an answer', () => {
    const early = { ...NOTHING_TOLD, reading: { ...READING, answer: null } }
    expect(shareCards(early, [0])).toEqual({ cards: [], first: 0 })
  })
})
