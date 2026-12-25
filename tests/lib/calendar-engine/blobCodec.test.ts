import { describe, it, expect } from 'vitest'
import { BLOB_FORM, decodeBlob, encodeBlob } from '@/lib/calendar-engine/blobCodec'

describe('blobCodec', () => {
  it('round-trips arrays (month cells shape)', () => {
    const cells = Array.from({ length: 31 }, (_, i) => ({
      datetime: `2026-07-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`,
      signals: [
        { id: `astro.transit.Saturn|Sun|square.2026-07-${i}`, korean: '토성 스퀘어', polarity: -1 },
      ],
      derivedScore: 50 + i,
    }))
    expect(decodeBlob(encodeBlob(cells))).toEqual(cells)
  })

  it('round-trips objects (finished month shape)', () => {
    const month = { ym: '2026-12', chart: { dayMaster: { name: '辛' } }, days: [] }
    expect(decodeBlob(encodeBlob(month))).toEqual(month)
  })

  it('gives back the same text, key order included (a plain jsonb row would reorder the keys)', () => {
    const value = { zebra: 1, a: { long_key: 'é 한글 ✦', b: null }, list: [{ y: 1, x: 2 }] }
    // jsonb hands the wrapper itself back with its keys in another order.
    const { __c, d } = encodeBlob(value) as { __c: string; d: string }
    expect(JSON.stringify(decodeBlob({ d, __c }))).toBe(JSON.stringify(value))
  })

  it('produces a wrapper tagged with the form name, not the raw value', () => {
    const encoded = encodeBlob([1, 2, 3]) as { __c?: string; d?: string }
    expect(BLOB_FORM).toBe('br1')
    expect(encoded.__c).toBe(BLOB_FORM)
    expect(typeof encoded.d).toBe('string')
  })

  it('passes plain arrays and objects through', () => {
    const list = [{ datetime: '2026-07-01T00:00:00.000Z' }]
    const object = { saju: { tag: 'natal' } }
    expect(decodeBlob(list)).toBe(list)
    expect(decodeBlob(object)).toBe(object)
  })

  it('throws on a damaged payload, so the caller can count it as a miss', () => {
    const good = encodeBlob({ ym: '2026-12' }) as { __c: string; d: string }
    expect(() => decodeBlob({ ...good, d: good.d.slice(0, 6) })).toThrow()
    expect(() => decodeBlob({ ...good, d: '' })).toThrow()
  })

  it.each([
    ['no text', { __c: 'br1' }],
    ['a text that is not a string', { __c: 'br1', d: null }],
    ['another form', { __c: 'br0', d: 'iwGAAwM=' }],
  ])('throws on a wrapper with %s instead of passing it on as the value', (_label, stored) => {
    expect(() => decodeBlob(stored)).toThrow()
  })

  it('packs redundant data far below the raw JSON size', () => {
    const cells = Array.from({ length: 31 }, () => ({
      datetime: '2026-07-01T00:00:00.000Z',
      signals: Array.from({ length: 180 }, (_, j) => ({
        id: `astro.transit.Saturn|Sun|square.2026-07-01#${j}`,
        korean: '토성이 본명 태양을 스퀘어로 압박하는 흐름',
        english: 'Saturn squares natal Sun',
        polarity: -1,
        weight: 0.8,
      })),
    }))
    const raw = JSON.stringify(cells).length
    const encoded = encodeBlob(cells) as { d: string }
    expect(encoded.d.length).toBeLessThan(raw / 5)
  })
})
