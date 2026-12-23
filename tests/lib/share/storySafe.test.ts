import { describe, it, expect } from 'vitest'
import { storySafeLife, storySafeReport, storySafeTarot } from '@/lib/share/storySafe'
import { life, report, summary, tarot } from '../../components/share/storyFixtures'

describe('storySafe — no names or birth data on story images', () => {
  it('tarot: drops the free-text question and the QR, keeps the reading', () => {
    const out = storySafeTarot(tarot)
    expect(out.question).toBe('')
    expect(out.qrDataUrl).toBeUndefined()
    expect(out.keyMessage).toBe(tarot.keyMessage)
    expect(out.cards).toEqual(tarot.cards)
    expect(tarot.question).toBe('Will Jessica call me back?') // input untouched
  })

  it('life curve: drops the birth-year range, year axis and age-bearing subline', () => {
    const out = storySafeLife(life)
    expect(out.rangeLabel).toBeUndefined()
    expect(out.axisLabels).toBeUndefined()
    expect(out.subline).toBeUndefined()
    expect(JSON.stringify(out)).not.toMatch(/1991|2071|34/)
    expect(out.curve).toEqual(life.curve)
    // A subline without digits is kept.
    expect(storySafeLife({ ...life, subline: 'You are climbing.' }).subline).toBe(
      'You are climbing.'
    )
  })

  it('report: drops the person name and birth date', () => {
    const out = storySafeReport(report)
    expect(out.name).toBe('')
    expect(out.dateLabel).toBe('')
    expect(out.summary).toBe(summary)
  })
})
