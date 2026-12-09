/**
 * 분야 카드의 시각 문구 — 한 시각이 분명히 앞설 때만, 카드와 같은 부호일 때만(캘린더 감사
 * ai-text-09). 동점이면 첫 행(자시 23-01시)이 이겨 절반이 밤 시각이었고, 마찰 카드에도
 * "흐름이 살아난다" 가 붙었다.
 */
import { describe, it, expect } from 'vitest'
import { deriveDayDomains } from '@/lib/calendar-engine/derivers/dayDomains'

describe('dayDomains moon time clause (ai-text-09)', () => {
  const moon = (when: string, whenEn: string, polarity: number) => ({
    body: 'Moon',
    aspectKo: '삼각',
    aspectEn: 'trine',
    when,
    whenEn,
    polarity,
  })

  it('a friction card never ends with "the flow picks up"', () => {
    const r = deriveDayDomains({
      iljinSibsin: '정재',
      sex: '여',
      scoreBand: 'mid',
      ko: false,
      evidence: {
        transits: [{ body: 'Mars', aspect: 'square', polarity: -3 }],
        shinsal: [],
        crossActivations: [],
        moon: [{ ...moon('23-01시', '11pm–1am', 1), body: 'Sun' }],
      },
    })
    const health = r!.domains.find((d) => d.key === 'health')!
    expect(health.bodyEn).toMatch(/friction|strain|tires|rough/i)
    expect(health.bodyEn).not.toMatch(/flow picks up/)
  })

  it('a tie between two hours names no hour', () => {
    const r = deriveDayDomains({
      iljinSibsin: '정재',
      sex: '여',
      scoreBand: 'mid',
      ko: false,
      evidence: {
        transits: [],
        shinsal: [],
        crossActivations: [],
        moon: [
          { ...moon('23-01시', '11pm–1am', 1), body: 'Sun' },
          { ...moon('09-11시', '9–11am', 1), body: 'Sun' },
        ],
      },
    })
    const health = r!.domains.find((d) => d.key === 'health')!
    expect(health.bodyEn).not.toMatch(/11pm–1am|9–11am/)
  })

  it('one clear leading hour with the card sign is still named', () => {
    const r = deriveDayDomains({
      iljinSibsin: '정재',
      sex: '여',
      scoreBand: 'mid',
      ko: false,
      evidence: {
        transits: [],
        shinsal: [],
        crossActivations: [],
        moon: [
          { ...moon('23-01시', '11pm–1am', 1), body: 'Sun' },
          { ...moon('09-11시', '9–11am', 2), body: 'Sun' },
        ],
      },
    })
    const health = r!.domains.find((d) => d.key === 'health')!
    expect(health.bodyEn).toMatch(/9–11am/)
  })
})
