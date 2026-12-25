/**
 * The look of one day: a picture, one short sentence, a few things, the good hours and why, in this order.
 * The same part stands under the month, in the window of a day and beside the month on a laptop.
 */
import { render, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DayFace, dayWhy, stripSpan } from '@/components/calendar/fortune/DayFace'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'
import { skyLine } from '@/lib/calendar-engine/plain/dayKinds'
import type { DayActs, DayKind, PlainDay } from '@/lib/calendar-engine/plain/plainTypes'
import { ui } from '@/lib/calendar-engine/plain/plainWords'
import { actsOf, makeMonth } from './fixture'

const month = makeMonth('2026-12', { acts: true })
const today = '2026-12-11'
const draw = (day: PlainDay, over: Partial<DayActs> = {}, locale: 'en' | 'ko' = 'en') => {
  const shown = { ...day, acts: { ...day.acts!, ...over } }
  const { container } = render(
    <DayFace day={shown} acts={shown.acts} month={month} locale={locale} todayIso={today} />
  )
  return container
}
const dayOf = (k: DayKind, hours: string | null = '9:00 am – 3:00 pm'): PlainDay => ({
  ...month.days[14],
  k,
  hours,
  acts: actsOf(15, k),
})

describe('the face of a day', () => {
  it('goes picture, name, things, hours, why', () => {
    const el = draw(dayOf('best'))
    const at = (selector: string) => {
      const found = el.querySelector(selector)
      expect(found, selector).not.toBeNull()
      return found!
    }
    const order = [
      '[data-kind="favor"]',
      'h2',
      `.${styles.words}`,
      `.${styles.hours}`,
      `.${styles.whys}`,
    ]
    order.slice(1).forEach((s, i) => {
      expect(
        at(order[i]).compareDocumentPosition(at(s)) & Node.DOCUMENT_POSITION_FOLLOWING,
        `${order[i]} before ${s}`
      ).toBeTruthy()
    })
    expect(at('h2').textContent).toBe('Best day to ask a favor')
    expect(at(`.${styles.words}`).textContent).toBe(
      'Do: advice · asking for a babysitter · help moving'
    )
    expect(at(`.${styles.hours}`).textContent).toBe('Best hours 9 am–3 pm')
    expect(el.querySelectorAll('img')).toHaveLength(1)
    // The name of the day stands beside the picture, so a screen reader hears it once.
    expect(at('img').getAttribute('alt')).toBe('')
  })

  it('puts the dot in front of a thing, so that no row can end with a loose one', () => {
    const pieces = [...draw(dayOf('good')).querySelectorAll(`.${styles.words} .${styles.part}`)]
    expect(pieces).toHaveLength(3)
    for (const [i, p] of pieces.entries()) {
      expect(p.textContent).not.toMatch(/·\s*$/)
      // It has a box of its own: at the start of a row that box stands outside and is cut off.
      expect(p.querySelector(`.${styles.dot}`)?.textContent ?? null).toBe(i ? ' · ' : null)
    }
  })

  it('crosses out what is better another day, and tells no good hours for it', () => {
    const el = draw(dayOf('easy'))
    expect(el.querySelector('[data-sign="cross"]')).not.toBeNull()
    expect(el.querySelector('h2')!.textContent).toBe('Big work stuff: another day')
    expect(el.querySelector(`.${styles.words}`)!.textContent).toMatch(/^Careful: a job interview/)
    expect(el.querySelector(`.${styles.hours}`)).toBeNull()
  })

  it('a cloud day for rest keeps its tick and says what waits', () => {
    const el = draw(dayOf('easy'), {
      kind: 'rest',
      side: 'do',
      title: 'Good day for rest',
      under: 'Big plans: another day',
      words: ['music', 'an easy dinner', 'a cup of tea'],
    })
    expect(el.querySelector('[data-sign]')!.getAttribute('data-sign')).toBe('tick')
    expect(el.textContent).toContain('Big plans: another day')
    expect(el.querySelector(`.${styles.words}`)!.textContent).toMatch(/^Do: music/)
  })

  it('a sun without one kind shows the mark and the line to do instead of three things', () => {
    const el = draw(dayOf('good'), { kind: 'any', words: undefined, title: 'A good day' })
    expect(el.querySelector('img')).toBeNull()
    expect(el.querySelector(`.${styles.words}`)!.textContent).toBe(
      'Do: Ask for the big favor (day 15).'
    )
  })

  it('gives no hours on a day without a mark, and none for a day that is over', () => {
    expect(draw(dayOf('ordinary')).querySelector(`.${styles.hours}`)).toBeNull()
    const past = { ...month.days[0], hours: '9:00 am – 3:00 pm' }
    const el = draw(past)
    expect(el.querySelector(`.${styles.hours}`)).toBeNull()
    expect(el.textContent).toContain('Past day')
  })

  it('names both systems, each with its own reason and nothing that one confirms the other', () => {
    const whys = draw(dayOf('good')).querySelector<HTMLElement>(`.${styles.whys}`)!
    expect(within(whys).getByRole('heading').textContent).toBe('Why')
    expect([...whys.querySelectorAll('b')].map((b) => b.textContent)).toEqual([
      'Korean astrology (saju):',
      'Western astrology:',
    ])
    expect(whys.textContent).not.toMatch(/agree|confirm/i)
  })
})

describe('which reasons stand open', () => {
  const acts = actsOf(15, 'good')

  it('a Western angle that counts is told as it is', () => {
    for (const skyState of ['help', 'against', 'unknown'] as const)
      expect(dayWhy({ ...acts, skyState }, 'en').shown[1]).toBe(acts.skyWhy)
  })

  it('an angle that does not count waits in the fold: open stands what Western astrology does say', () => {
    const extra =
      'By Western astrology it is also a good day for a date (Moon and Venus, 10:43 pm).'
    for (const skyState of ['none', 'touch', 'mixed', 'night', 'short', 'place'] as const) {
      const with_ = dayWhy({ ...acts, skyState, skyExtra: extra }, 'en')
      expect(with_.shown).toEqual([acts.sajuWhy, extra])
      expect(with_.folded).toContain(acts.skyWhy)
      const without = dayWhy({ ...acts, skyState }, 'en')
      expect(without.shown).toEqual([acts.sajuWhy, ui('skyNone', 'en')])
    }
    expect(dayWhy({ ...acts, skyState: 'against', skyExtra: extra }, 'en').folded).toContain(extra)
  })

  it('without a reason in either one the note stands alone', () => {
    const none = dayWhy({ ...acts, basis: 'none', note: 'A good day.', skyState: 'none' }, 'en')
    expect(none.shown).toEqual(['A good day.'])
    expect(none.folded).toEqual([acts.sajuWhy, acts.skyWhy])
  })

  it('says that nothing counts in the very words of the engine', () => {
    for (const L of ['en', 'ko'] as const)
      expect(skyLine('sport', { word: 'none', timed: true, missing: null, young: false }, L)).toBe(
        ui('skyNone', L)
      )
  })
})

describe('the strip of the good hours', () => {
  it('goes from six in the morning to midnight', () => {
    expect(stripSpan('9:00 am – 3:00 pm')).toEqual({ from: 1 / 6, to: 1 / 2 })
    expect(stripSpan('3:00 pm – 11:00 pm')).toEqual({ from: 1 / 2, to: 17 / 18 })
    // After midnight the strip ends at its edge.
    expect(stripSpan('9:00 pm – 1:00 am')).toEqual({ from: 5 / 6, to: 1 })
    expect(stripSpan(null)).toBeNull()
  })
})
