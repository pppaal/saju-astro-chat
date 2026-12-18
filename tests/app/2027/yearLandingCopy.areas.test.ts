/**
 * 성장 계획 #2 — /2027 첫 화면 문구의 삶의 쪽 이름은 엔진 영역(areas.ts)에서 돈 · 건강 말을 뺀 것.
 * 광고 안전: 돈 · 건강 약속이 없고, 이름은 실제 보고서가 보여 주는 영역과 맞아야 한다.
 */
import { describe, it, expect } from 'vitest'
import { yearLandingCopy } from '@/app/2027/yearLandingCopy'
import { AREAS, areaLabel } from '@/lib/destiny/yearReport/areas'

describe('/2027 landing copy — ad-safe area names (growth plan #2)', () => {
  it('names love and people, work, home and your ideas — never money or health', () => {
    const en = yearLandingCopy('en', 2027, 25).what
    expect(en).toContain('love and people, work, home, your ideas')
    expect(en).not.toMatch(/money|health|wealth/i)
    const ko = yearLandingCopy('ko', 2027, 25).what
    expect(ko).toContain('사랑과 사람·일·집·내 생각')
    expect(ko).not.toMatch(/돈|건강|재물/)
  })

  it('each named part is a real engine area (label minus its money/roots/creative tail)', () => {
    const en = AREAS.map((a) => areaLabel(a, 'en').toLowerCase())
    // Love & people · Work & money · Home & roots · Ideas & creative work
    expect(en).toEqual(
      expect.arrayContaining([
        'love & people',
        'work & money',
        'home & roots',
        'ideas & creative work',
      ])
    )
    expect(en.join(' ')).not.toMatch(/health/)
    const ko = AREAS.map((a) => areaLabel(a, 'ko'))
    expect(ko).toEqual(expect.arrayContaining(['사랑과 사람', '일과 돈', '집과 뿌리']))
  })
})
