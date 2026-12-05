/**
 * moneyCopy — 결제 경로 공용 문구(S1b): 모든 항목이 ko/en 한 쌍, 영어 쪽에 한글 없음, 'Best value' ·
 * 보너스 · '% off' 문구 없음(결정 23), 숫자는 자리표시자로만. 가입 보너스 · 5장 스프레드의 수는
 * 서버 SSOT(creditService · creditCosts)와 같다.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import * as copy from '@/components/v9/moneyCopy'
import { SIGNUP_BONUS } from '@/lib/credits/creditService'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { getAllCreditPackIds } from '@/lib/config/pricing'

type Pair = { ko: string; en: string }
const isPair = (v: unknown): v is Pair =>
  !!v &&
  typeof v === 'object' &&
  typeof (v as Pair).ko === 'string' &&
  typeof (v as Pair).en === 'string'

function collect(v: unknown, p: string, out: Array<[string, Pair]>) {
  if (isPair(v)) out.push([p, v])
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) collect(x, `${p}.${k}`, out)
}

const pairs: Array<[string, Pair]> = []
for (const [name, v] of Object.entries(copy)) if (typeof v === 'object') collect(v, name, pairs)

const SRC = readFileSync(path.resolve(__dirname, '../../../src/components/v9/moneyCopy.ts'), 'utf8')

describe('moneyCopy', () => {
  it('문구 쌍이 모였다', () => {
    expect(pairs.length).toBeGreaterThan(20)
  })

  it.each(pairs)('%s — ko/en 둘 다 비어 있지 않고, en 에 한글이 없다', (_p, bi) => {
    expect(bi.ko.trim()).not.toBe('')
    expect(bi.en.trim()).not.toBe('')
    expect(bi.en).not.toMatch(/[ᄀ-ᇿ㄰-㆏가-힯]/)
  })

  it.each(pairs)('%s — ko/en 자리표시자가 같다', (_p, bi) => {
    const keys = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    expect(keys(bi.ko)).toEqual(keys(bi.en))
  })

  it('문구에 숫자를 적지 않는다 — 팩 크기 · 가격 · 보너스는 자리표시자', () => {
    for (const [, bi] of pairs) {
      // '5장 스프레드' · 'five-card' 만 예외(LARGE_SPREAD_CARDS 가 tsc 로 묶는다).
      expect(bi.en.replace('five-card', '')).not.toMatch(/\d/)
      expect(bi.ko.replace('5장', '')).not.toMatch(/\d/)
    }
  })

  it('결정 23 — Best value · 보너스 · % off 문구 없음', () => {
    for (const [, bi] of pairs) {
      expect(bi.en).not.toMatch(/best value|bonus|% off|discount/i)
      expect(bi.ko).not.toMatch(/보너스|할인|최저가/)
    }
    expect(copy.PACK.recommended.en).toBe('Recommended')
  })

  it('가입 보너스 · 5장 스프레드 수는 서버 SSOT 와 같다(타입 고정 + 값 확인)', () => {
    expect(copy.SIGNUP_BONUS_CREDITS).toBe(SIGNUP_BONUS)
    expect(copy.LARGE_SPREAD_CARDS).toBe(CREDIT_COSTS.tarotReading.largeSpreadMinCards)
    // 클라이언트 번들 경계 — creditService 는 타입으로만 가져온다.
    expect(SRC).toMatch(/import type \{ SIGNUP_BONUS \} from '@\/lib\/credits\/creditService'/)
    expect(SRC).not.toMatch(/import \{[^}]*SIGNUP_BONUS[^}]*\} from '@\/lib\/credits/)
  })

  it('팩 이름은 pricing.ts 의 모든 팩을 덮고, ko 는 /success 팩 라벨과 같다', () => {
    expect(Object.keys(copy.PACK_NAME).sort()).toEqual(getAllCreditPackIds().sort())
    const ko = JSON.parse(
      readFileSync(path.resolve(__dirname, '../../../src/i18n/locales/ko/misc.json'), 'utf8')
    ) as { success: { packs: Record<string, string> } }
    for (const id of getAllCreditPackIds()) {
      expect(copy.PACK_NAME[id].ko).toBe(ko.success.packs[id])
    }
  })
})
