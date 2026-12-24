import { describe, expect, it } from 'vitest'
import { formatStripeMoney, stripeMajorUnits } from '@/lib/payments/stripeMoney'

describe('stripeMajorUnits — Stripe 금액은 통화의 가장 작은 단위', () => {
  it.each([
    ['usd', 999, 9.99],
    ['eur', 999, 9.99],
    ['krw', 5900, 5900],
    ['jpy', 1200, 1200],
    ['vnd', 250000, 250000],
    ['clp', 9000, 9000],
    // Stripe 는 이 둘을 소수 두 자리로 센다.
    ['isk', 130000, 1300],
    ['ugx', 3600000, 36000],
    ['kwd', 3070, 3.07],
  ])('%s %i → %d', (currency, minor, major) => {
    expect(stripeMajorUnits(minor, currency)).toBe(major)
    expect(stripeMajorUnits(minor, currency.toUpperCase())).toBe(major)
  })
})

describe('formatStripeMoney', () => {
  it('통화 기호와 자릿수가 맞는다', () => {
    expect(formatStripeMoney(999, 'usd', 'en')).toBe('$9.99')
    expect(formatStripeMoney(5900, 'krw', 'en')).toBe('₩5,900')
    expect(formatStripeMoney(5900, 'krw', 'ko')).toBe('₩5,900')
    expect(formatStripeMoney(1200, 'jpy', 'en')).toBe('¥1,200')
    expect(formatStripeMoney(999, 'usd', 'ko')).toBe('US$9.99')
  })

  it('모르는 통화 글자여도 멈추지 않는다', () => {
    expect(formatStripeMoney(999, '??', 'en')).toBe('9.99 ??')
  })
})
