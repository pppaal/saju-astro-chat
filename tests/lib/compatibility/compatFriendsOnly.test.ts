/**
 * 만 18세가 안 된 사람이 있는 두 사람 — 상담 자료의 줄들이 친구 · 가족용으로 바뀌는 자리(순수 함수).
 * 실제 자료 전체는 compatCounselorUnder18.real.node.test.ts, 프롬프트 규칙은 counselorUnder18.test.ts.
 */
import { describe, expect, it } from 'vitest'
import { buildRelationToneBlock, getRelation } from '@/lib/compatibility/counselor/relationConfig'
import { formatPersonalShinsal } from '@/lib/compatibility/personalShinsal'
import { formatSajuSynastry } from '@/lib/compatibility/sajuSynastryFormatter'

const LANGS = ['en', 'ko'] as const
const RELATIONS = [
  'lover',
  'crush',
  'spouse',
  'engaged',
  'ex',
  'friend',
  'family',
  'sibling',
  'colleague',
  'business',
  'other',
] as const

describe('the tone line for the relationship they picked', () => {
  it.each(RELATIONS)('%s: never a tone for a couple', (relation) => {
    const { romantic } = getRelation(relation)
    for (const lang of LANGS) {
      const picked = buildRelationToneBlock(relation, lang)
      const block = buildRelationToneBlock(relation, lang, 'my date', true)
      // 연인 같은 사이와 '기타'는 친구 톤, 나머지는 고른 그대로.
      expect(block).toBe(
        romantic || relation === 'other' ? buildRelationToneBlock('friend', lang) : picked
      )
      expect(block).not.toContain('my date')
      expect(buildRelationToneBlock(relation, lang, undefined, false)).toBe(picked)
    }
  })

  it('nothing picked: still no line', () => {
    expect(buildRelationToneBlock(undefined, 'en', undefined, true)).toBe('')
  })
})

describe('the star lines', () => {
  const stars = [
    { kind: '금여성', pillars: ['day'] },
    { kind: '천덕귀인', pillars: ['month'] },
  ]

  it('one person: grace instead of luck with a spouse', () => {
    expect(formatPersonalShinsal('B', stars, 'en')).toContain('(day, spouse fortune, grace)')
    expect(formatPersonalShinsal('B', stars, 'ko')).toContain('금여성(일, 배우자 복·기품)')
    expect(formatPersonalShinsal('B', stars, 'en', true)).toContain('(day, grace)')
    expect(formatPersonalShinsal('B', stars, 'ko', true)).toContain('금여성(일, 기품)')
    expect(formatPersonalShinsal('B', stars, 'en', true)).toContain('protection, virtue')
  })

  it('two people: no spouse stars, no attraction stars, no chemistry', () => {
    // 1984-08-17 09:15 · 2011-05-02 14:40 — 배우자성, 홍염, 도화가 모두 걸리는 두 사람.
    const pillars = (text: string) => text.split(' ').map(([stem, branch]) => ({ stem, branch }))
    const input = {
      pillarsA: pillars('甲子 壬申 癸未 丙辰'),
      pillarsB: pillars('辛卯 壬辰 丁巳 丁未'),
      genderA: 'male',
      genderB: 'female',
    } as const
    const COUPLE = {
      en: /spouse|wife|husband|attraction|peach|red charm/i,
      ko: /배우자|처성|부성|끌림|도화|년살|홍염/,
    }
    for (const lang of LANGS) {
      const adults = formatSajuSynastry({ ...input, lang })
      expect(adults).toMatch(COUPLE[lang])
      expect(formatSajuSynastry({ ...input, lang, friends: false })).toBe(adults)
      const friends = formatSajuSynastry({ ...input, lang, friends: true })
      expect(friends.match(COUPLE[lang])?.[0] ?? null).toBeNull()
      // 나머지 줄은 그대로 — 어른 자료에서 줄을 덜어 낸 것뿐이다(12신살 줄은 한 칸만 빠진다).
      const kept = adults.split('\n')
      const changed = friends.split('\n').filter((line) => !kept.includes(line))
      for (const line of changed) expect(line).toMatch(/12-sinsal|12신살|sinsal \(|신살 \(/)
    }
  })
})
