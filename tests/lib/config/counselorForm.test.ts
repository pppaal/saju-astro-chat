import { describe, expect, it } from 'vitest'
import { counselorForm } from '@/lib/config/counselorForm'

describe('COUNSELOR_FORM', () => {
  it('is the sheet unless the value is exactly "rules"', () => {
    for (const value of [undefined, '', 'sheet', 'SHEET', 'rule', 'no', '0'])
      expect(counselorForm({ COUNSELOR_FORM: value })).toBe('sheet')
    for (const value of ['rules', ' Rules ', 'RULES'])
      expect(counselorForm({ COUNSELOR_FORM: value })).toBe('rules')
  })
})
