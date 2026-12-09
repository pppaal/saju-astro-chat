/**
 * 미성년 필터를 실제 카피 풀 전체에 돌려 '깨진 문장'이 나오지 않는지 본다
 * (calendar-fix 리뷰 3번).
 *
 * 토큰 치환만 검사하던 테스트는 실제 풀 문장에서의 오탐을 놓쳤다:
 *  - EN 'sort out guarantee, lease and credential papers' → 'a promise made for others, lease …'
 *  - EN 'place the bet small' → 'place the risk small', 'a one-shot bet' → 'a one-shot risk'
 *  - KO 동사 '빚다'(손으로 빚는) → '빌린 돈는', '보증서' → '남의 약속 떠안기서'
 *  - KO 받침이 다른 치환어 뒤 조사: '계획나'·'계획를'·'떠안기은'·'조급함는'
 *
 * 풀 = 미성년 화면에서 minorSafeText 를 거치는 소스(분야 카드 ADVICE·CAUTION_BODY 등,
 * 행동 처방, 깊이 읽기, 신살 장면, 교차 의미 KO/EN)의 모든 문자열 리터럴 + 분야·행동
 * 파생기의 조합 결과.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { minorSafeText, MINOR_SAFE_REPLACEMENTS } from '@/lib/calendar-engine/minorSafe'
import { SAJU_ASTRO_MAPPINGS } from '@/lib/calendar-engine/data/saju-astro-mapping'
import { deriveDayDomains } from '@/lib/calendar-engine/derivers/dayDomains'
import { deriveDayActions } from '@/lib/calendar-engine/derivers/dayActions'

const POOL_FILES = [
  'src/lib/calendar-engine/derivers/dayDomains.ts',
  'src/lib/calendar-engine/derivers/dayActions.ts',
  'src/lib/calendar-engine/derivers/dayDeepRead.ts',
  'src/lib/calendar-engine/derivers/plainLanguage.ts',
  'src/lib/calendar-engine/data/saju-astro-mapping.ts',
]

const HANGUL = /[가-힣]/

/** 소스의 문자열 리터럴('…', "…", `…`; 템플릿 자리는 X). */
function literals(src: string): string[] {
  const out: string[] = []
  for (const re of [/'((?:[^'\\\n]|\\.)*)'/g, /"((?:[^"\\\n]|\\.)*)"/g, /`((?:[^`\\]|\\.)*)`/g])
    for (const m of src.matchAll(re)) out.push(m[1].replace(/\$\{[^}]*\}/g, 'X'))
  return out.filter((s) => s.length >= 3)
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 받침 유무로 틀린 조사 — 받침 있음 뒤 '는·가·를·와·나', 없음 뒤 '은·이·을·과·이나·으로'. */
function wrongJosa(word: string): string[] {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  if (code < 0 || code >= 11172) return []
  const jong = code % 28
  return jong === 0 ? ['은', '이', '을', '과', '이나', '으로'] : ['는', '가', '를', '와', '나']
}

const KO_REPLACEMENT_JOSA = MINOR_SAFE_REPLACEMENTS.ko.map((r) => {
  const wrong = wrongJosa(r)
  return new RegExp(`${escapeRe(r)}(?:${wrong.join('|')})(?![가-힣])`)
})

const BROKEN_EN = [
  /a promise made for others,/,
  /place the risk/,
  /one-shot risk/,
  /place risky moves/,
  /like saving up/,
  /\ban (?:plans|something|plan)\b/,
  /\brecognition and recognition\b/,
]
const BROKEN_KO = [/빌린 돈(?:는|어|고|다)/, /떠안기서/, /([가-힣]+)·\1(?![가-힣])/]

/** 깨진 출력 목록 — 입력에 이미 있던 패턴은 필터 탓이 아니므로 뺀다. */
function broken(input: string, lang: 'ko' | 'en'): string[] {
  const out = minorSafeText(input, lang)
  if (out === input) return []
  const hits: string[] = []
  const checks = lang === 'ko' ? [...BROKEN_KO, ...KO_REPLACEMENT_JOSA] : BROKEN_EN
  for (const re of checks) if (re.test(out) && !re.test(input)) hits.push(`${re} ← ${out}`)
  if (lang === 'en') {
    // 'a/an' 뒤 첫 글자 — 치환으로 새로 생긴 불일치만.
    const an = (s: string) => (s.match(/\ban [b-df-hj-np-tv-z]/gi) ?? []).length
    if (an(out) > an(input)) hits.push(`article ← ${out}`)
  }
  return hits
}

describe('minorSafeText over the real copy pools', () => {
  const pool = [...new Set(POOL_FILES.flatMap((f) => literals(readFileSync(join(f), 'utf8'))))]

  it('the scan sees the pools (sanity)', () => {
    expect(pool.length).toBeGreaterThan(800)
    expect(pool).toContain('See the board big, place the bet small.')
  })

  it('no string comes out broken (KO with KO rules, EN with EN rules)', () => {
    const hits = pool.flatMap((s) => broken(s, HANGUL.test(s) ? 'ko' : 'en'))
    expect(hits).toEqual([])
  })

  it('cross meanings (KO/EN) come out unbroken, and the verb 빚다 stays', () => {
    const hits: string[] = []
    for (const m of SAJU_ASTRO_MAPPINGS) {
      hits.push(...broken(m.meaning.ko, 'ko'), ...broken(m.meaning.en, 'en'))
      if (/빚는/.test(m.meaning.ko)) expect(minorSafeText(m.meaning.ko, 'ko')).toMatch(/빚는/)
    }
    expect(hits).toEqual([])
  })

  it('composed day area cards and actions come out unbroken', () => {
    const SIBSIN = ['비견', '겁재', '식신', '상관', '정재', '편재', '정관', '편관', '정인', '편인']
    const hits = new Set<string>()
    const walk = (v: unknown, en: boolean) => {
      if (typeof v === 'string') broken(v, en ? 'en' : 'ko').forEach((h) => hits.add(h))
      else if (Array.isArray(v)) v.forEach((x) => walk(x, en))
      else if (v && typeof v === 'object')
        for (const [k, val] of Object.entries(v)) walk(val, /En$/.test(k) ? true : en)
    }
    for (const s of SIBSIN)
      for (const band of ['good', 'mid', 'low'] as const)
        for (const sex of ['남', '여'])
          for (let seed = 0; seed < 8; seed++)
            for (const daySalt of [0, 1, 2]) {
              walk(deriveDayDomains({ iljinSibsin: s, sex, scoreBand: band, seed, daySalt }), false)
              walk(
                deriveDayDomains({ iljinSibsin: s, sex, scoreBand: band, seed, ko: false }),
                true
              )
              walk(deriveDayActions({ iljinSibsin: s, scoreBand: band, seed }), false)
            }
    expect([...hits]).toEqual([])
  })
})

describe('minorSafeText — named cases from the review', () => {
  it.each([
    ['sort out guarantee, lease and credential papers', 'en', 'sort out ID and credential papers'],
    ['See the board big, place the bet small.', 'en', 'See the board big, keep each step small.'],
    [
      'all-or-nothing energy — place bets carefully',
      'en',
      'all-or-nothing energy — pick your moves carefully',
    ],
    [
      'a one-shot bet to win it all back at once',
      'en',
      'a one-shot move to win it all back at once',
    ],
    ['식신 × 금성 — 누리고 빚는 결.', 'ko', '식신 × 금성 — 누리고 빚는 결.'],
    [
      '공동 지갑·계 모임·보증서는 새는 구멍이 되기 쉬우니',
      'ko',
      '공동 지갑·친구와의 돈거래는 새는 구멍이 되기 쉬우니',
    ],
    ['보증서를 챙기세요', 'ko', '약속 문서를 챙기세요'],
    ['빚을 갚는 날', 'ko', '빌린 돈을 갚는 날'],
  ] as const)('%s', (input, lang, want) => {
    expect(minorSafeText(input, lang)).toBe(want)
  })

  it('KO particles follow the replacement word', () => {
    expect(minorSafeText('친구가 끌어들이는 투자나 한턱', 'ko')).toBe(
      '친구가 끌어들이는 계획이나 한턱'
    )
    expect(minorSafeText('새 투자를 벌이기보다', 'ko')).toBe('새 계획을 벌이기보다')
    expect(minorSafeText('큰 지출·보증은 미루고', 'ko')).toBe('큰 지출·남의 약속 떠안기는 미루고')
    expect(minorSafeText('욕심·투기는 늦추세요', 'ko')).toBe('욕심·조급함은 늦추세요')
    expect(minorSafeText('상사와 부딪치기', 'ko')).toBe('선생님과 부딪치기')
  })
})
