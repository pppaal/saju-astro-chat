import { describe, expect, it } from 'vitest'
import {
  readBirthday,
  restOfMask,
  settleBirthday,
  showBirthday,
  typeBirthday,
} from '@/components/compatibility/couple/birthday'

const TODAY = { y: 2026, m: 12, d: 23 }

/** One key after the other, as a thumb does it. "<" is the delete key at the end of the field. */
function keys(text: string, locale: 'en' | 'ko' = 'en', start = ''): string {
  return [...text].reduce(
    (field, key) => typeBirthday(field, key === '<' ? field.slice(0, -1) : field + key, locale),
    start
  )
}

describe('typing a birthday', () => {
  it('puts the slashes in by itself', () => {
    expect(keys('03141992')).toBe('03 / 14 / 1992')
    expect(keys('19920314', 'ko')).toBe('1992 / 03 / 14')
  })

  it('puts a 0 in front where only one reading is possible', () => {
    expect(keys('741990')).toBe('07 / 04 / 1990')
    expect(keys('1990745', 'ko')).toBe('1990 / 07 / 04')
    // 1 can still become 10, 11 or 12, and 3 can become the 30th.
    expect(keys('1')).toBe('1')
    expect(keys('073')).toBe('07 / 3')
  })

  it('takes slashes, dots and dashes from people who type them', () => {
    expect(keys('3/14/1992')).toBe('03 / 14 / 1992')
    expect(keys('3/4/1992')).toBe('03 / 04 / 1992')
    expect(keys('12-1-1988')).toBe('12 / 01 / 1988')
    expect(keys('1992.3.14', 'ko')).toBe('1992 / 03 / 14')
  })

  it.each([
    ['1992-03-14', '03 / 14 / 1992'],
    ['3/14/1992', '3 / 14 / 1992'],
    ['March 14, 1992', '03 / 14 / 1992'],
    ['Sept. 5th 1988', '09 / 05 / 1988'],
    ['14 March 1992', '03 / 14 / 1992'],
    ['1992년 3월 14일', '03 / 14 / 1992'],
  ])('reads a pasted %s', (pasted, shown) => {
    const field = typeBirthday('', pasted, 'en')
    expect(field).toBe(shown)
    expect(readBirthday(field, 'en', TODAY).kind).toBe('ok')
  })

  it.each([
    '1992-03-14',
    '1992/03/14',
    '1992 3 14',
    '19920314',
    '14 Mar 1992',
    '14-Mar-1992',
    'Mar 14, 1992',
  ])('understands %s, key by key', (typed) => {
    expect(readBirthday(keys(typed), 'en', TODAY)).toEqual({ kind: 'ok', iso: '1992-03-14' })
  })

  it.each([
    ['30 Jan 1992', '01 / 30 / 1992', '30 Jan'],
    ['4 July 1990', '07 / 04 / 1990', '4 July'],
    ['31-Dec-1999', '12 / 31 / 1999', '31 Dec'],
    ['2nd March 2001', '03 / 02 / 2001', '2 nd March'],
  ])('reads %s as %s and never shows half a date', (typed, date, onTheWay) => {
    expect(keys(typed)).toBe(date)
    expect(keys(typed.slice(0, typed.search(/.\d{4}$/)))).toBe(onTheWay)
  })

  it('waits with the year first until the day is whole, and hides the other order', () => {
    expect(keys('1992-03-1')).toBe('1992-03-1')
    expect(settleBirthday('1992-03-1', 'en', TODAY)).toBe('03 / 01 / 1992')
    expect(keys('1992-3-4')).toBe('03 / 04 / 1992')
    expect(restOfMask('1992-0', 'MM / DD / YYYY')).toBe('')
    expect(restOfMask('1992 / ', 'YYYY / MM / DD')).toBe('MM / DD')
    // The day first is no order we can guess: that one still gets its sentence.
    expect(readBirthday(keys('19/03/1992'), 'en', TODAY)).toEqual({ kind: 'month', month: 19 })
    expect(readBirthday(keys('1992-14-03'), 'en', TODAY)).toEqual({ kind: 'month', month: 14 })
  })

  it('keeps letters until they are a date, and says that the date is not finished', () => {
    expect(typeBirthday('Marc', 'March', 'en')).toBe('March')
    expect(readBirthday('March', 'en', TODAY)).toEqual({ kind: 'unfinished' })
  })

  it('can be deleted to the last digit, over the slashes', () => {
    const steps: string[] = []
    let field = '03 / 14 / 1992'
    while (field && steps.length < 20) {
      field = typeBirthday(field, field.slice(0, -1), 'en')
      steps.push(field)
    }
    expect(steps).toEqual([
      '03 / 14 / 199',
      '03 / 14 / 19',
      '03 / 14 / 1',
      '03 / 14',
      '03 / 1',
      '03',
      '0',
      '',
    ])
  })

  it('goes on after a correction in the middle of the way', () => {
    expect(keys('0314<<<<0714')).toBe('07 / 14 / ')
    expect(keys('03<')).toBe('0')
  })

  it('changes one part of a full date without touching the others', () => {
    // The caret stands behind the 1 of 14: delete it, type a 2.
    const without = typeBirthday('03 / 14 / 1992', '03 / 4 / 1992', 'en')
    expect(without).toBe('03 / 4 / 1992')
    expect(typeBirthday(without, '03 / 24 / 1992', 'en')).toBe('03 / 24 / 1992')
  })

  it('pads a corrected part when the field is left', () => {
    expect(settleBirthday('3 / 4 / 1992', 'en', TODAY)).toBe('03 / 04 / 1992')
  })

  it('completes a short year when the field is left', () => {
    expect(settleBirthday('03 / 14 / 92', 'en', TODAY)).toBe('03 / 14 / 1992')
    expect(settleBirthday('03 / 14 / 05', 'en', TODAY)).toBe('03 / 14 / 2005')
    expect(settleBirthday('03 / 14 / 27', 'en', TODAY)).toBe('03 / 14 / 1927')
    expect(settleBirthday('03 / 1', 'en', TODAY)).toBe('03 / 1')
  })

  it('shows what is still to type', () => {
    expect(restOfMask('', 'MM / DD / YYYY')).toBe('MM / DD / YYYY')
    expect(restOfMask('03 / ', 'MM / DD / YYYY')).toBe('DD / YYYY')
    expect(restOfMask('03 / 14 / 1992', 'MM / DD / YYYY')).toBe('')
    expect(restOfMask('March', 'MM / DD / YYYY')).toBe('')
  })
})

describe('reading a birthday', () => {
  it('gives the date', () => {
    expect(readBirthday('03 / 14 / 1992', 'en', TODAY)).toEqual({ kind: 'ok', iso: '1992-03-14' })
    expect(readBirthday('1992 / 03 / 14', 'ko', TODAY)).toEqual({ kind: 'ok', iso: '1992-03-14' })
    expect(showBirthday('1992-03-14', 'en')).toBe('03 / 14 / 1992')
    expect(showBirthday('1992-03-14', 'ko')).toBe('1992 / 03 / 14')
  })

  it('says exactly what is wrong', () => {
    expect(readBirthday('', 'en', TODAY)).toEqual({ kind: 'empty' })
    expect(readBirthday('03 / 14 / ', 'en', TODAY)).toEqual({ kind: 'unfinished' })
    expect(readBirthday('14 / 03 / 1992', 'en', TODAY)).toEqual({ kind: 'month', month: 14 })
    expect(readBirthday('02 / 30 / 1990', 'en', TODAY)).toEqual({
      kind: 'day',
      month: 'February 1990',
      days: 28,
    })
    expect(readBirthday('02 / 29 / 1992', 'en', TODAY).kind).toBe('ok')
    expect(readBirthday('03 / 14 / 1899', 'en', TODAY)).toEqual({ kind: 'old' })
  })

  it('knows today and tomorrow', () => {
    expect(readBirthday('12 / 23 / 2026', 'en', TODAY).kind).toBe('ok')
    expect(readBirthday('12 / 24 / 2026', 'en', TODAY)).toEqual({ kind: 'future' })
  })
})
