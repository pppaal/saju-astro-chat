import { describe, it, expect } from 'vitest'
import {
  readUtmParams,
  sanitizeUtmFields,
  sanitizeUtmValue,
  UTM_MAX_LENGTH,
} from '@/lib/analytics/utm'

describe('sanitizeUtmValue', () => {
  it('lowercases and keeps only a-z 0-9 . _ -', () => {
    expect(sanitizeUtmValue('Threads')).toBe('threads')
    expect(sanitizeUtmValue('fire goat 2027')).toBe('fire_goat_2027')
    expect(sanitizeUtmValue('bio+link')).toBe('bio_link')
    expect(sanitizeUtmValue('<script>alert(1)</script>')).toBe('scriptalert1script')
    expect(sanitizeUtmValue('ünï©ødé')).toBe('nd')
  })

  it('drops email-like values entirely instead of stripping the @', () => {
    expect(sanitizeUtmValue('me@example.com')).toBeNull()
    expect(sanitizeUtmValue('jane.doe@gmail.com')).toBeNull()
    expect(sanitizeUtmValue('Newsletter jane.doe@gmail.com')).toBeNull()
    expect(sanitizeUtmValue('jane.doe%40gmail.com')).toBeNull()
    expect(sanitizeUtmValue('jane.doe (at) gmail.com')).toBeNull()
    expect(sanitizeUtmValue('jane[at]mail.example.org')).toBeNull()
    expect(sanitizeUtmValue('@destinypal')).toBeNull()
    // 이메일이 아닌 평범한 라벨은 그대로
    expect(sanitizeUtmValue('boost-2026-12-08')).toBe('boost-2026-12-08')
    expect(sanitizeUtmValue('self_reply')).toBe('self_reply')
    expect(sanitizeUtmValue('meet at noon')).toBe('meet_at_noon')
    expect(sanitizeUtmValue('newsletter.dec')).toBe('newsletter.dec')
  })

  it('caps the value at 64 characters', () => {
    const out = sanitizeUtmValue('a'.repeat(500))
    expect(out).toHaveLength(UTM_MAX_LENGTH)
    expect(UTM_MAX_LENGTH).toBe(64)
  })

  it('returns null for empty, all-stripped or non-string input', () => {
    expect(sanitizeUtmValue('')).toBeNull()
    expect(sanitizeUtmValue('   ')).toBeNull()
    expect(sanitizeUtmValue('★★★')).toBeNull()
    expect(sanitizeUtmValue(42)).toBeNull()
    expect(sanitizeUtmValue({ x: 1 })).toBeNull()
    expect(sanitizeUtmValue(undefined)).toBeNull()
  })
})

describe('readUtmParams', () => {
  it('reads only the three utm keys from a query string', () => {
    expect(
      readUtmParams('?utm_source=threads&utm_medium=bio&utm_campaign=dec&s=card&email=x@y.z')
    ).toEqual({ utm_source: 'threads', utm_medium: 'bio', utm_campaign: 'dec' })
  })

  it('returns an empty object when there is no query or no utm', () => {
    expect(readUtmParams('')).toEqual({})
    expect(readUtmParams('?ref=abc')).toEqual({})
  })

  it('decodes + and %20 so the server can normalise them', () => {
    expect(readUtmParams('?utm_campaign=fire+goat%202027')).toEqual({
      utm_campaign: 'fire goat 2027',
    })
  })
})

describe('sanitizeUtmFields', () => {
  it('maps beacon keys to PageView fields', () => {
    expect(
      sanitizeUtmFields({ utm_source: 'Instagram', utm_medium: 'Bio', utm_campaign: 7 })
    ).toEqual({ utmSource: 'instagram', utmMedium: 'bio', utmCampaign: null })
  })

  it('an email in one tag nulls only that tag', () => {
    expect(
      sanitizeUtmFields({
        utm_source: 'newsletter',
        utm_medium: 'email',
        utm_campaign: 'jane.doe@gmail.com',
      })
    ).toEqual({ utmSource: 'newsletter', utmMedium: 'email', utmCampaign: null })
  })
})
