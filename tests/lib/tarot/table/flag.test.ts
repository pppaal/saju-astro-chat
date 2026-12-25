import { describe, expect, it } from 'vitest'
import { tarotTableEnabled } from '@/lib/tarot/table/flag'

describe('tarotTableEnabled', () => {
  it('is on unless it is plainly switched off', () => {
    for (const v of [undefined, '', ' ', 'on', 'ON ', '1', 'true', 'yes please']) {
      expect(tarotTableEnabled({ TAROT_TABLE: v })).toBe(true)
    }
    for (const v of ['off', ' OFF ', '0', 'false', 'False']) {
      expect(tarotTableEnabled({ TAROT_TABLE: v })).toBe(false)
    }
  })
})
