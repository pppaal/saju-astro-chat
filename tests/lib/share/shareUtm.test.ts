import { describe, it, expect } from 'vitest'
import { withShareUtm } from '@/lib/share/shareUtm'

describe('withShareUtm', () => {
  it('adds utm_source=share&utm_medium=<surface> to a bare path', () => {
    expect(withShareUtm('/free', 'tarot')).toBe('/free?utm_source=share&utm_medium=tarot')
  })

  it('keeps an existing query (invite links) and appends with &', () => {
    expect(withShareUtm('/compatibility/free?invite=abc', 'compatibility')).toBe(
      '/compatibility/free?invite=abc&utm_source=share&utm_medium=compatibility'
    )
  })

  it('keeps a hash at the end', () => {
    expect(withShareUtm('/free#tools', 'life')).toBe('/free?utm_source=share&utm_medium=life#tools')
  })

  it('works for QR surfaces', () => {
    expect(withShareUtm('/free', 'tarot-qr')).toBe('/free?utm_source=share&utm_medium=tarot-qr')
  })

  it('the tags survive the visit beacon sanitiser unchanged', async () => {
    const { readUtmParams, sanitizeUtmFields } = await import('@/lib/analytics/utm')
    const href = withShareUtm('/integrated-report?invite=x', 'report')
    const fields = sanitizeUtmFields(readUtmParams(href.slice(href.indexOf('?'))))
    expect(fields).toEqual({ utmSource: 'share', utmMedium: 'report', utmCampaign: null })
  })
})
