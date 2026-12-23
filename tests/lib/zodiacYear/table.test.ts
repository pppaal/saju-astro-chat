import { describe, expect, it } from 'vitest'
import { TABLE_PATH } from '@/lib/zodiacYear/paths'
import {
  answerText,
  guestList,
  inviteText,
  isFull,
  kindsOf,
  leaveSeat,
  peopleOf,
  picturePath,
  readSeats,
  seatsOfPath,
  tablePath,
  takeSeat,
  topWords,
} from '@/lib/zodiacYear/table'
import { looksRight, TABLE_COLUMNS, TABLE_PLACES, TABLE_ROWS } from '@/lib/zodiacYear/tableLayout'
import { TABLE_MAX_SEATS, YEAR_ANIMALS, type YearAnimal } from '@/lib/zodiacYear/types'

const twelve = (animal: YearAnimal) => Array.from({ length: TABLE_MAX_SEATS }, () => animal)

describe('the address of a table', () => {
  it.each(['rabbit', 'ox-rabbit-rabbit-snake', YEAR_ANIMALS.join('-'), twelve('pig').join('-')])(
    'reads %s and writes it back',
    (slug) => {
      const seats = readSeats(slug)
      expect(seats).not.toBeNull()
      expect(tablePath(seats!)).toBe(`${TABLE_PATH}/${slug}`)
      expect(seatsOfPath(tablePath(seats!))).toEqual(seats)
    }
  )

  it.each([
    '',
    'cat',
    'Rabbit',
    'sheep',
    'rabbit-',
    'rabbit-ox',
    'ox--rabbit',
    'ox-1997',
    'ox-1997-04-12',
    [...twelve('ox'), 'pig'].join('-'),
    'constructor',
  ])('knows no table %s', (slug) => {
    expect(readSeats(slug)).toBeNull()
  })

  it('the empty table has the plain address, and other pages are no table', () => {
    expect(tablePath([])).toBe('/korean-zodiac/table')
    expect(seatsOfPath('/korean-zodiac/table')).toEqual([])
    expect(seatsOfPath('/korean-zodiac/rabbit')).toBeNull()
    expect(seatsOfPath('/korean-zodiac/tables')).toBeNull()
  })

  it('the picture has the address of its table', () => {
    expect(picturePath(['snake', 'ox'])).toBe('/korean-zodiac/table/ox-snake/picture?v=1')
  })
})

describe('sitting down and getting up', () => {
  it('keeps the order of the wheel and leaves the old list alone', () => {
    const before: YearAnimal[] = ['ox', 'snake']
    expect(takeSeat(before, 'rabbit')).toEqual(['ox', 'rabbit', 'snake'])
    expect(before).toEqual(['ox', 'snake'])
  })

  it('one of two Rabbits gets up', () => {
    expect(leaveSeat(['ox', 'rabbit', 'rabbit'], 'rabbit')).toEqual(['ox', 'rabbit'])
    expect(leaveSeat(['ox'], 'rabbit')).toEqual(['ox'])
  })

  it('has twelve seats, not thirteen', () => {
    const full = twelve('dog')
    expect(isFull(full)).toBe(true)
    expect(takeSeat(full, 'rat')).toEqual(full)
  })

  it('counts people and kinds', () => {
    expect(peopleOf(['ox', 'rabbit', 'rabbit'], 'rabbit')).toBe(2)
    expect(kindsOf(['rabbit', 'ox', 'rabbit'])).toEqual(['ox', 'rabbit'])
  })
})

describe('the words that travel with a table', () => {
  it('asks the question, whoever sits there', () => {
    expect(inviteText(['rabbit']).en).toBe('I’m the Rabbit. Which one are you?')
    expect(inviteText(['rabbit', 'rabbit']).en).toBe('Two of us are Rabbits. Which one are you?')
    expect(inviteText(['ox', 'rabbit', 'rabbit', 'snake']).en).toBe(
      'We have 3 of the 12 zodiac animals. Which one are you?'
    )
    expect(inviteText(twelve('ox')).en).toBe('Twelve of us are Oxen. Which one are you?')
    expect(inviteText(YEAR_ANIMALS).en).toBe('All 12 zodiac animals are at this table.')
  })

  it('answers whoever asked', () => {
    expect(answerText(['ox', 'snake'], 'snake').en).toBe(
      'I’m the Snake. That makes 2 of the 12 zodiac animals.'
    )
    expect(answerText(['snake', 'snake'], 'snake').en).toBe('I’m the Snake too.')
    expect(answerText(YEAR_ANIMALS, 'pig').en).toBe(
      'I’m the Pig. Now all 12 zodiac animals are at our table.'
    )
  })

  it('names the guests in plain English and Korean', () => {
    expect(guestList(['rabbit'])).toEqual({ en: 'a Rabbit', ko: '토끼띠' })
    expect(guestList(['ox', 'snake']).en).toBe('an Ox and a Snake')
    expect(guestList(['ox', 'rabbit', 'rabbit', 'snake'])).toEqual({
      en: 'an Ox, two Rabbits and a Snake',
      ko: '소띠, 토끼띠 둘, 뱀띠',
    })
  })

  it('the table top says little', () => {
    expect(topWords([]).small.en).toBe('One of these is yours.')
    expect(topWords(['rabbit']).small.en).toBe('I’m the Rabbit.')
    expect(topWords(['ox', 'rabbit', 'snake'])).toMatchObject({
      big: { en: ['Which one', 'are you?'] },
      small: { en: 'We have 3 of the 12.' },
    })
    expect(topWords(YEAR_ANIMALS).big.en).toEqual(['All twelve', 'are here.'])
  })

  it('every sentence has its Korean pair and keeps the languages apart', () => {
    const tables: YearAnimal[][] = [['goat'], ['ox', 'ox'], ['ox', 'pig'], [...YEAR_ANIMALS]]
    for (const seats of tables)
      for (const words of [
        inviteText(seats),
        answerText(seats, seats[0]),
        guestList(seats),
        topWords(seats).small,
      ]) {
        expect(words.en).not.toMatch(/[가-힣'!]/)
        expect(words.ko).toMatch(/[가-힣]/)
      }
  })
})

describe('where they sit', () => {
  it('twelve different places around the table, none on it', () => {
    const places = YEAR_ANIMALS.map((animal) => TABLE_PLACES[animal])
    expect(new Set(places.map(String)).size).toBe(12)
    for (const [column, row] of places)
      expect(
        column === 0 || column === TABLE_COLUMNS - 1 || row === 0 || row === TABLE_ROWS - 1
      ).toBe(true)
  })

  it('goes round like a clock and everybody looks to the middle', () => {
    const steps = YEAR_ANIMALS.map((animal, i) => {
      const [a, b] = TABLE_PLACES[animal]
      const [c, d] = TABLE_PLACES[YEAR_ANIMALS[(i + 1) % 12]]
      return Math.abs(a - c) + Math.abs(b - d)
    })
    expect(steps).toEqual(Array.from({ length: 12 }, () => 1))
    expect(YEAR_ANIMALS.filter(looksRight)).toEqual([
      'ox',
      'tiger',
      'rabbit',
      'dragon',
      'snake',
      'horse',
    ])
  })
})
