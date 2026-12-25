import { describe, expect, it } from 'vitest'
import {
  createReadingParser,
  createSseDecoder,
  parseTableReading,
  type TableStreamEvent,
} from '@/lib/tarot/table/stream'
import { paragraphsOf, piecesWithCardNames, piecesWithLooks } from '@/lib/tarot/table/looks'
import {
  chunksOf,
  DRAWN,
  OLD_READING_TEXT,
  OPENING,
  READING_JSON,
  READING_TEXT,
} from '../../../fixtures/tarotTable'

function run(text: string, size: number, cards = 3) {
  const parser = createReadingParser(cards)
  const events: TableStreamEvent[] = chunksOf(text, size).flatMap((c) => parser.push(c))
  return { events, reading: parser.end() }
}

const cardEvents = (events: readonly TableStreamEvent[]) =>
  events.flatMap((e) => (e.type === 'card' ? [e.index] : []))

describe('createReadingParser', () => {
  it.each([1, 7, 60, 100000])('says each card is ready once, in order (pieces of %i)', (size) => {
    const { events, reading } = run(READING_TEXT, size)
    expect(cardEvents(events)).toEqual([0, 1, 2])
    expect(events.at(-1)?.type).toBe('done')
    expect(events.filter((e) => e.type === 'done')).toHaveLength(1)
    expect(reading?.answer.overall).toBe(READING_JSON.overall)
    expect(reading?.cards[0].looks).toEqual(READING_JSON.cards[0].looks)
    expect(reading?.degraded).toBe(false)
  })

  it('gives card 1 before card 2 is written', () => {
    const upTo = READING_TEXT.indexOf('"If you look"')
    const { events, reading } = run(READING_TEXT.slice(0, upTo), 9)
    expect(cardEvents(events)).toEqual([0])
    expect(reading).toBeNull()
  })

  it('shows the words of the card being written, then of the answer', () => {
    const { events } = run(READING_TEXT, 5)
    const typing = events.flatMap((e) => (e.type === 'typing' ? [e] : []))
    expect(typing.map((t) => t.index)).toEqual([...typing.map((t) => t.index)].sort())
    expect(new Set(typing.map((t) => t.index))).toEqual(new Set([0, 1, 2, 3]))
    for (const t of typing.filter((x) => x.index === 0)) {
      expect(READING_JSON.cards[0].interpretation.startsWith(t.text.trimEnd())).toBe(true)
    }
  })

  it('is not fooled by brackets, quotes and field names inside the words', () => {
    const tricky = JSON.stringify({
      cards: [
        { position: 'A', interpretation: 'He said "cards": [{ "x" }] and \\ left. 한글 {' },
        { position: 'B', interpretation: 'ok }]' },
      ],
      overall: 'fine',
    })
    const { events, reading } = run(tricky, 3, 2)
    expect(cardEvents(events)).toEqual([0, 1])
    expect(reading?.cards[0].interpretation).toBe('He said “cards”: [{ “x” }] and \\ left. 한글 {')
  })

  it('takes the stand-in text that follows a broken reading, and marks it as not real', () => {
    const parser = createReadingParser(2)
    parser.push('{"cards":[{"position":"A","interpretation":"half a rea')
    const standIn = JSON.stringify({
      overall: 'Please try again.',
      cards: [
        { position: 'A', interpretation: 'later' },
        { position: 'B', interpretation: 'later' },
      ],
      advice: '',
      degraded: true,
    })
    const events = parser.push(standIn)
    expect(cardEvents(events)).toEqual([0, 1])
    expect(parser.end()?.degraded).toBe(true)
  })

  it('does not call it done when a card is missing or the answer is empty', () => {
    expect(run(READING_TEXT, 50, 5).reading).toBeNull()
    expect(run(JSON.stringify({ ...READING_JSON, overall: '' }), 50).reading).toBeNull()
    expect(run('', 1).reading).toBeNull()
    expect(run('Sorry, I cannot do that.', 5).reading).toBeNull()
  })
})

describe('the opening', () => {
  it.each([1, 9, 100000])(
    'says the opening once, whole, before any card (pieces of %i)',
    (size) => {
      const { events, reading } = run(READING_TEXT, size)
      expect(events[0]).toEqual({ type: 'opening', text: OPENING })
      expect(events.filter((e) => e.type === 'opening')).toHaveLength(1)
      expect(cardEvents(events)).toEqual([0, 1, 2])
      expect(reading?.answer.opening).toBe(OPENING)
    }
  )

  it('does not show half an opening, and does not wait for the first card', () => {
    const upTo = (text: string) => run(READING_TEXT.slice(0, READING_TEXT.indexOf(text)), 4).events
    expect(upTo('still careful')).toEqual([])
    expect(upTo('"cards"').map((e) => e.type)).toEqual(['opening'])
  })

  it('keeps the opening when the last field was cut off', () => {
    const cut = READING_TEXT.slice(0, READING_TEXT.indexOf('if you left'))
    expect(parseTableReading(cut, 3)?.answer.opening).toBe(OPENING)
  })

  it('is missing in an old reading, and nothing else is', () => {
    expect(run(OLD_READING_TEXT, 9).events.some((e) => e.type === 'opening')).toBe(false)
    expect(parseTableReading(OLD_READING_TEXT, 3)?.answer.opening).toBe('')
  })
})

describe('parseTableReading', () => {
  it('opens a reading saved before the new fields existed', () => {
    const old = parseTableReading(OLD_READING_TEXT, 3)
    expect(old?.cards.map((c) => c.position)).toEqual(['Staying', 'Looking', 'Pace'])
    expect(old?.cards[0]).toMatchObject({ looks: [] })
    expect(old?.answer).toMatchObject({ opening: '', ask: '' })
  })

  it('reads through a code fence, and keeps a paid reading whose last field was cut off', () => {
    expect(parseTableReading('```json\n' + READING_TEXT + '\n```', 3)).not.toBeNull()
    const cut = READING_TEXT.slice(0, READING_TEXT.indexOf('if you left'))
    expect(parseTableReading(cut, 3)?.answer.overall).toBe(READING_JSON.overall)
  })
})

describe('the words that send your eyes to the picture', () => {
  const looksFor = (words: string) => {
    const interpretation = 'He’s stopped. Look at his head, it’s right down.'
    const card = { position: 'A', looks: [{ spot: 'face', words }], interpretation }
    return parseTableReading(JSON.stringify({ cards: [card], overall: 'ok' }), 1)?.cards[0].looks
  }

  it.each([
    ['Look at his head', 'Look at his head'],
    ["He's stopped", 'He’s stopped'],
    ['look at his head.', 'Look at his head'],
    ['his arms are full', 'his arms are full'],
  ])('%s → %s', (written, found) => {
    expect(looksFor(written)).toEqual([{ spot: 'face', words: found }])
  })

  it('start with one that is really in the text', () => {
    const said = { spot: 'face', words: 'Look at his head.' }
    const never = { spot: 'arms', words: 'His arms are tight.' }
    const card = { position: 'A', looks: [never, said], interpretation: 'Look at his head.' }
    const read = parseTableReading(JSON.stringify({ cards: [card], overall: 'ok' }), 1)
    expect(read?.cards[0].looks).toEqual([said, never])
  })
})

describe('createSseDecoder', () => {
  it('joins lines cut in the middle and skips what is not data', () => {
    const decode = createSseDecoder()
    const wire =
      ': hb\n\ndata: {"content":""}\n\ndata: {"content":"ab"}\n\ndata: {"error":"x","refunded":true}\n\ndata: [DONE]\n\n'
    expect(chunksOf(wire, 4).flatMap(decode)).toEqual([
      { content: 'ab' },
      { error: 'x' },
      { refunded: true },
    ])
  })
})

describe('words you can tap', () => {
  const card = READING_JSON.cards[1]

  it('cuts the text without changing it', () => {
    const [first, second] = paragraphsOf(card.interpretation)
    const pieces = piecesWithLooks(first, card.looks)
    expect(pieces.map((p) => p.text).join('')).toBe(first)
    expect(pieces[0]).toEqual({ text: 'Now look where he’s looking.', spot: 'face' })
    expect(piecesWithLooks(second, card.looks)[0]).toEqual({ text: 'His feet', spot: 'feet' })
  })

  it('drops a mark whose words are not in the text', () => {
    const looks = [{ spot: 'face', words: 'not here' }]
    expect(piecesWithLooks('Plain.', looks)).toEqual([{ text: 'Plain.' }])
    expect(piecesWithLooks('', looks)).toEqual([{ text: '' }])
  })

  it('links the names of the cards on the table, once each', () => {
    const text = READING_JSON.overall
    const pieces = piecesWithCardNames(
      text,
      DRAWN.map((d) => d.card)
    )
    expect(pieces.map((p) => p.text).join('')).toBe(text)
    expect(pieces.flatMap((p) => (p.card === undefined ? [] : [p.card]))).toEqual([0, 1, 2])
  })
})
