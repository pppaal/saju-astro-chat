/**
 * The cross-mapping lines are baked into cached month cells and reach the tier screen and the
 * counselor context. They must read as tendencies with no money, legal, safety or travel object
 * (same honesty filter as the plain calendar, plus the deal/venture words a line could imply).
 */
import { describe, it, expect } from 'vitest'
import { SAJU_ASTRO_MAPPINGS } from '@/lib/calendar-engine/data/saju-astro-mapping'
import { honestyViolations } from '@/lib/calendar-engine/plain/plainCalendar'

const EXTRA: readonly RegExp[] = [
  /\bventures?\b/i,
  /\bdeals?\b/i,
  /\bsales\b/i,
  /\bbrokering\b/i,
  /\bnegotiat/i,
  /\bpromotion\b/i,
  /\bformal commitments\b/i,
  /\brelocat/i,
  /\bdriving\b/i,
  /\btrips?\b/i,
]
const KO_EXTRA: readonly RegExp[] = [
  /거래/,
  /중개/,
  /영업/,
  /협상/,
  /교섭/,
  /승진/,
  /출장/,
  /이주/,
  /운전/,
]

describe('saju x astro mapping lines (cached in cells)', () => {
  it('no English line makes a money, legal, safety or travel call', () => {
    const bad = SAJU_ASTRO_MAPPINGS.flatMap((m) => {
      const hits = [
        ...honestyViolations(m.meaning.en),
        ...EXTRA.filter((re) => re.test(m.meaning.en)).map((re) => re.source),
      ]
      return hits.length ? [`${m.saju} x ${m.astro}: ${hits.join(', ')}`] : []
    })
    expect(bad).toEqual([])
  })

  it('no Korean line names a deal, negotiation, promotion, trip or driving', () => {
    const bad = SAJU_ASTRO_MAPPINGS.filter((m) => KO_EXTRA.some((re) => re.test(m.meaning.ko))).map(
      (m) => `${m.saju} x ${m.astro}`
    )
    expect(bad).toEqual([])
  })
})
