/** 돈 알림의 종류 — 문장에 금액·이름·주소·오류 원문이 없고, 경계 숫자가 맞는지. */
import { describe, expect, it } from 'vitest'
import { MONEY_KINDS, MONEY_KIND_LIST, aiCostsMore, manyBroken, manyNew } from '@/lib/money/kinds'

describe('what the owner reads', () => {
  it.each(MONEY_KIND_LIST)('%s: one plain sentence and a page of the admin', (kind) => {
    const { body, url } = MONEY_KINDS[kind]
    expect(body).toMatch(/요\.$/)
    expect(body.length).toBeLessThanOrEqual(70)
    // 숫자 · 주소 · 통화 · 영어 낱말(오류 원문)이 들어갈 자리가 없다. AI 만 영어다.
    expect(body.replaceAll('AI', '')).not.toMatch(/[@\d$₩/A-Za-z]/)
    expect(body).not.toMatch(/분쟁|차지백|웹훅|세션|API/)
    expect(url).toMatch(/^\/admin(\/[a-z-]+)?$/)
  })

  it('names no pausing for a rush of gifts, because nothing pauses by itself', () => {
    expect(MONEY_KINDS.gift_rush.body).not.toMatch(/멈|중지|정지|끄|껐/)
  })
})

describe('the limits', () => {
  it('stays silent at twenty new members and speaks at twenty-one', () => {
    expect(manyNew(20)).toBe(false)
    expect(manyNew(21)).toBe(true)
  })

  it('speaks when the AI cost over ten dollars and less money came in', () => {
    expect(aiCostsMore(10_010_000, 0)).toBe(true)
    expect(aiCostsMore(10_010_000, 30_00)).toBe(false)
    expect(aiCostsMore(10_000_000, 0)).toBe(false)
    expect(aiCostsMore(31_000_000, 30_00)).toBe(true)
  })

  it('lets one answer that broke pass', () => {
    expect(manyBroken(1)).toBe(false)
    expect(manyBroken(2)).toBe(true)
  })
})
