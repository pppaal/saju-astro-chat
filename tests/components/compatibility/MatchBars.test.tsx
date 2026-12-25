import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MatchBars } from '@/components/compatibility/MatchBars'
import type { CompatBandScores } from '@/lib/compatibility/compatBandVerdict'

const BAND: CompatBandScores = {
  eastern_hap: 72.4,
  eastern_chung: 88,
  elements_match: 5,
  synastry_harmonic: 64,
  synastry_tension: 40,
}
const rows = () => screen.queryAllByRole('listitem').map((row) => row.textContent)

describe('the bars of a match', () => {
  it('says every part in words with its rounded number, and in words when there is next to nothing', () => {
    render(<MatchBars band={BAND} locale="en" />)
    expect(rows()).toEqual([
      'Bonds in saju72',
      'Few clashes in saju88',
      'Elements that fill each other’s gapsfew',
      'Ease between the birth charts64',
      'Little tension between the birth charts40',
    ])
  })

  it('has the same parts in Korean', () => {
    render(<MatchBars band={BAND} locale="ko" />)
    expect(rows()).toHaveLength(5)
    expect(rows()[2]).toBe('오행을 서로 채워 주는 정도적음')
  })

  it('leaves out what was not measured, and everything without a measure', () => {
    const { container, rerender } = render(<MatchBars band={{ eastern_hap: 50 }} locale="en" />)
    expect(rows()).toEqual(['Bonds in saju50'])
    rerender(<MatchBars band={null} locale="en" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('never draws a bar longer than its line', () => {
    const { container } = render(<MatchBars band={{ eastern_hap: 140 }} locale="en" />)
    expect(container.querySelector('[style]')).toHaveStyle({ width: '100%' })
  })
})
