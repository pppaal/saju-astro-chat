import { describe, expect, it } from 'vitest'
import { tarotTableEnabled } from '@/lib/tarot/table/flag'

describe('tarotTableEnabled', () => {
  it('is off unless it is plainly switched on', () => {
    for (const v of [undefined, '', ' ', 'off', '0', 'false', 'yes please', 'no']) {
      expect(tarotTableEnabled({ TAROT_TABLE: v })).toBe(false)
    }
    for (const v of ['on', 'ON ', '1', 'true']) {
      expect(tarotTableEnabled({ TAROT_TABLE: v })).toBe(true)
    }
  })
})
