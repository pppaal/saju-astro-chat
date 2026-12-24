/**
 * Stem Element Mapping Tests
 *
 * Tests for heavenly stem to five element mapping
 */

import { ELEMENT_KO_TO_EN, STEM_TO_ELEMENT_EN } from '@/lib/saju/constants'

describe('ELEMENT_KO_TO_EN', () => {
  it('maps Korean elements to English', () => {
    expect(ELEMENT_KO_TO_EN['목']).toBe('Wood')
    expect(ELEMENT_KO_TO_EN['화']).toBe('Fire')
    expect(ELEMENT_KO_TO_EN['토']).toBe('Earth')
    expect(ELEMENT_KO_TO_EN['금']).toBe('Metal')
    expect(ELEMENT_KO_TO_EN['수']).toBe('Water')
  })

  it('has 5 elements', () => {
    expect(Object.keys(ELEMENT_KO_TO_EN)).toHaveLength(5)
  })
})

describe('STEM_TO_ELEMENT_EN', () => {
  it('maps Chinese stems to English elements', () => {
    expect(STEM_TO_ELEMENT_EN['甲']).toBe('wood')
    expect(STEM_TO_ELEMENT_EN['丙']).toBe('fire')
    expect(STEM_TO_ELEMENT_EN['戊']).toBe('earth')
    expect(STEM_TO_ELEMENT_EN['庚']).toBe('metal')
    expect(STEM_TO_ELEMENT_EN['壬']).toBe('water')
  })

  it('maps Korean stems to English elements', () => {
    expect(STEM_TO_ELEMENT_EN['갑']).toBe('wood')
    expect(STEM_TO_ELEMENT_EN['병']).toBe('fire')
    expect(STEM_TO_ELEMENT_EN['무']).toBe('earth')
    expect(STEM_TO_ELEMENT_EN['경']).toBe('metal')
    expect(STEM_TO_ELEMENT_EN['임']).toBe('water')
  })
})
