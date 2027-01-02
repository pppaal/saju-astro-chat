/** 돈 알림의 종류 — 문장에 금액·이름·주소·오류 원문이 없고, 경계 숫자가 맞는지. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  MONEY_KINDS,
  MONEY_KIND_LIST,
  aiCostsMore,
  manyBroken,
  manyNew,
  sentenceOf,
  type MoneyKind,
} from '@/lib/money/kinds'

describe('what the owner reads', () => {
  const ALL: [name: string, kind: MoneyKind, cases: string[]][] = [
    ...MONEY_KIND_LIST.map((kind): [string, MoneyKind, string[]] => [kind, kind, []]),
    ['one payment', 'paid_no_credit', ['pi_a']],
    ['several payments', 'paid_no_credit', ['pi_a', 'pi_b']],
    ['one pack', 'cannot_pay', ['mini:inactive']],
  ]
  it.each(ALL)('%s: plain sentences and a page of the admin', (_name, kind, cases) => {
    const { body, url } = sentenceOf(kind, cases)
    expect(body).toMatch(/요\.$/)
    // 잠금 화면에서 다 보이는 길이.
    expect(body.length).toBeLessThanOrEqual(70)
    // 숫자 · 주소 · 통화 · 영어 낱말(오류 원문)이 들어갈 자리가 없다. AI 만 영어다.
    expect(body.replaceAll('AI', '')).not.toMatch(/[@\d$₩/A-Za-z]/)
    expect(body).not.toMatch(/분쟁|차지백|웹훅|세션|API/)
    expect(url).toMatch(/^\/admin(\/[a-z-]+)?(\?q=pi_a)?$/)
  })

  it('says one thing at a time: a rush of members and the cost of the AI are two kinds', () => {
    expect(MONEY_KINDS.gift_rush.body).not.toMatch(/AI|비용/)
    expect(MONEY_KINDS.ai_cost_rush.body).not.toMatch(/회원/)
  })

  it('several payments: says so and leads to the list with a link for each', () => {
    expect(sentenceOf('paid_no_credit', ['pi_a', 'pi_b'])).toMatchObject({
      body: expect.stringContaining('여러 건'),
      url: '/admin/audit',
    })
    expect(sentenceOf('paid_no_credit', ['pi_a']).url).toBe('/admin/reconcile?q=pi_a')
  })

  it('does not say that nobody can pay when one pack is wrong', () => {
    const body = (...cases: string[]) => sentenceOf('cannot_pay', cases).body
    expect(body('mini:inactive', 'plus:amount_mismatch')).toContain('크레딧 상품')
    expect(body('bad_key')).toContain('결제를 못 하고')
    expect(body('test_key', 'mini:inactive')).toContain('결제를 못 하고')
  })

  it('names the buttons of the pages as they are written there', () => {
    const page = (file: string) => readFileSync(`src/app/admin/${file}`, 'utf8')
    expect(page('revenue/PaymentsConfigCard.tsx')).toContain('점검하기')
    expect(page('reconcile/ReconcileClient.tsx')).toMatch(
      /점검 \(확인만\)[\s\S]*복구 \(크레딧 지급\)/
    )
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
