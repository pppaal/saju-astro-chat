import { describe, expect, it } from 'vitest'
import { COUNSELOR_VARIANTS, counselorPlan } from '@/lib/config/counselorVariant'

describe('COUNSELOR_VARIANT', () => {
  it('is the counselor as it is unless the value is exactly one of the others', () => {
    for (const value of [undefined, '', 'a', 'A', 'e', 'e3', 'E-1', 'a+', 'aplus', 'evidence', '1'])
      expect(counselorPlan({ COUNSELOR_VARIANT: value })).toEqual({
        variant: 'a',
        judgement: false,
      })
  })

  it('changes the instruction in a-plus and adds the data step by step in e0, e1 and e2', () => {
    const plan = (v: string) => counselorPlan({ COUNSELOR_VARIANT: v })
    expect(COUNSELOR_VARIANTS.map((v) => plan(v).judgement)).toEqual([
      false,
      true,
      true,
      true,
      true,
    ])
    expect(COUNSELOR_VARIANTS.map((v) => plan(v).evidence)).toEqual([undefined, undefined, 0, 1, 2])
    expect(plan(' E1 ').variant).toBe('e1')
  })

  it('has nothing to compare when the long answer is switched off', () => {
    for (const form of ['sheet', 'rules'])
      for (const v of COUNSELOR_VARIANTS)
        expect(counselorPlan({ COUNSELOR_FORM: form, COUNSELOR_VARIANT: v }).variant).toBe('a')
  })
})
