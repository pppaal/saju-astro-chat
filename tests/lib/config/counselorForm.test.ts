import { describe, expect, it } from 'vitest'
import { counselorForm, isLong, usesSheet } from '@/lib/config/counselorForm'

describe('COUNSELOR_FORM', () => {
  it('is long unless the value is exactly "sheet" or "rules"', () => {
    for (const value of [undefined, '', 'long', 'LONG', 'rule', 'sheets', 'no', '0'])
      expect(counselorForm({ COUNSELOR_FORM: value })).toBe('long')
    for (const value of ['sheet', ' Sheet ', 'SHEET'])
      expect(counselorForm({ COUNSELOR_FORM: value })).toBe('sheet')
    for (const value of ['rules', ' Rules ', 'RULES'])
      expect(counselorForm({ COUNSELOR_FORM: value })).toBe('rules')
  })

  it('sends the calculated tables in the long and in the short form', () => {
    expect((['long', 'sheet', 'rules'] as const).map(usesSheet)).toEqual([true, true, false])
    expect((['long', 'sheet', 'rules'] as const).map(isLong)).toEqual([true, false, false])
  })
})
