// dayShareHook — 평이한(flat) 중간밴드 날은 기복 풀을 쓰지 않고(ai-text-01),
// 오늘이 아닌 날엔 '오늘/내일/오늘밤' 어휘가 없는 날짜 중립 풀을 쓰며(ai-text-07),
// 다음 날이 더 낫지 않으면 '내일이 낫다/내일 다시 봐' 류 변형을 빼야 한다(ai-text-08).
import { describe, it, expect } from 'vitest'
import { dayShareHook } from '@/lib/share/shareHook'

const SEEDS = Array.from({ length: 40 }, (_, i) => i)
const SALTS = Array.from({ length: 31 }, (_, i) => i + 1)

const VOLATILE_WORDS =
  /seesaw|swing|splits|jams|on the fence|half right|tangles|move on mood|tables you can win|murky/i
const TODAY_WORDS_EN = /\b(today|tomorrow|tonight)\b|today['’]s|tomorrow['’]s/i
const TODAY_WORDS_KO = /오늘|내일/
const DEFER_WORDS = /tomorrow genuinely reads better|again tomorrow morning/i

function all(input: Omit<Parameters<typeof dayShareHook>[0], 'seed' | 'daySalt'>) {
  const out: string[] = []
  for (const seed of SEEDS)
    for (const daySalt of SALTS) {
      const h = dayShareHook({ ...input, seed, daySalt })
      out.push(`${h.headline} ${h.subline ?? ''}`)
    }
  return out
}

describe('dayShareHook flavor (ai-text-01)', () => {
  it('a flat mixed day never gets a swing/seesaw hook', () => {
    const lines = all({ tone: 'mixed', flavor: 'flat', score: 52, ko: false })
    expect(lines.filter((l) => VOLATILE_WORDS.test(l))).toEqual([])
  })

  it('a volatile mixed day still uses the mixed pool', () => {
    const lines = all({ tone: 'mixed', flavor: 'volatile', score: 52, ko: false })
    expect(lines.some((l) => VOLATILE_WORDS.test(l))).toBe(true)
  })
})

describe('dayShareHook dated pool (ai-text-07)', () => {
  for (const tone of ['positive', 'mixed', 'caution'] as const) {
    for (const flavor of ['flat', 'volatile'] as const) {
      it(`EN ${tone}/${flavor} hook for another day has no today/tomorrow/tonight`, () => {
        const lines = all({
          tone,
          flavor,
          score: tone === 'positive' ? 80 : 50,
          ko: false,
          isToday: false,
        })
        expect(lines.filter((l) => TODAY_WORDS_EN.test(l))).toEqual([])
      })
      it(`KO ${tone}/${flavor} hook for another day has no 오늘/내일`, () => {
        const lines = all({
          tone,
          flavor,
          score: tone === 'positive' ? 64 : 50,
          ko: true,
          isToday: false,
        })
        expect(lines.filter((l) => TODAY_WORDS_KO.test(l))).toEqual([])
      })
    }
  }

  it('today keeps the today-worded pool (default)', () => {
    const lines = all({ tone: 'caution', score: 30, ko: false })
    expect(lines.some((l) => TODAY_WORDS_EN.test(l))).toBe(true)
  })
})

describe('dayShareHook tomorrow promise (ai-text-08)', () => {
  it('drops "tomorrow is better" variants when tomorrow is not better', () => {
    const lines = all({ tone: 'caution', score: 30, ko: false, tomorrowBetter: false })
    expect(lines.filter((l) => DEFER_WORDS.test(l))).toEqual([])
  })

  it('keeps them when tomorrow is better', () => {
    const lines = all({ tone: 'caution', score: 30, ko: false, tomorrowBetter: true })
    expect(lines.some((l) => DEFER_WORDS.test(l))).toBe(true)
  })
})
