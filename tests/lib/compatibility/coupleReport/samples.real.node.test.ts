/**
 * Four whole reports, word for word, with the dates of our own calendar. When a sentence changes on
 * purpose: read the new text, then run this file with `-u`.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
import { buildCoupleDates, buildCoupleReport } from '@/lib/compatibility/coupleReport'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { OPTIONS, SAMPLES } from './people'
import { renderReport } from './render'

describeRealEphemeris('the samples', () => {
  it.each([
    ['1-maya-ethan-dating', SAMPLES.dating],
    ['2-dana-luis-married-no-times', SAMPLES.married],
    ['3-ruth-omar-friends', SAMPLES.friends],
    ['4-ethan-maya-crush', SAMPLES.crush],
  ] as const)(
    '%s',
    async (file, input) => {
      const report = await buildCoupleReport(input, OPTIONS)
      const whole = { ...report, dates: await buildCoupleDates(input, OPTIONS) }
      for (const language of ['en', 'ko'] as const) {
        await expect(renderReport(whole, language)).toMatchFileSnapshot(
          `./samples/${file}.${language}.txt`
        )
      }
    },
    120_000
  )
})
