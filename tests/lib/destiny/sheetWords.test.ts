/** The word table of the counselor sheet: complete, in both languages, and right for who is asking. */
import { describe, expect, it, vi } from 'vitest'
import {
  aspectWords,
  bodyWords,
  branchWords,
  bornWords,
  clockWords,
  dateList,
  everydayWords,
  groupOf,
  groupWords,
  houseTopic,
  pillarPlace,
  placedLetter,
  relationWords,
  roleWords,
  signWords,
  SHEET_PILLARS,
  SHEET_SIGNS,
  SheetWordError,
  spanList,
  spanWords,
  starWords,
  stemWords,
  type SheetGroup,
  type SheetLang,
  type SheetWho,
} from '@/lib/destiny/sheetWords'
import { sheetLine } from '@/lib/destiny/sheetRows'
import { logger } from '@/lib/logger'

const LANGS: SheetLang[] = ['en', 'ko']
const STEMS = [...'甲乙丙丁戊己庚辛壬癸']
const BRANCHES = [...'子丑寅卯辰巳午未申酉戌亥']
const GODS = '비견 겁재 식신 상관 편재 정재 편관 정관 편인 정인'.split(' ')
const GROUPS: SheetGroup[] = [0, 1, 2, 3, 4]
const everybody: SheetWho[] = (['female', 'male', null] as const).flatMap((sex) => [
  { sex, young: false, love: true },
  { sex, young: false, love: false },
  { sex, young: true, love: false },
])
const HANJA = /[\u2e80-\u9fff\uf900-\ufaff]/
const HANGUL = /[\uac00-\ud7a3]/

describe('a birth time at which the letters change', () => {
  it.each([
    ['23:29', false, 'at about 11:30 PM or later', '오후 11시 30분쯤부터'],
    ['00:32', true, 'before about 12:30 AM', '오전 12시 30분쯤 전에'],
    ['14:04', true, 'before about 2:00 PM', '오후 2시쯤 전에'],
    ['23:59', false, 'just before midnight', '자정 바로 전에'],
    ['00:04', true, 'just after midnight', '자정 바로 뒤에'],
  ] as const)('%s', (hm, before, en, ko) => {
    expect(bornWords(hm, before, 'en')).toBe(en)
    expect(bornWords(hm, before, 'ko')).toBe(ko)
  })
})

it("says which letters people mean by a 'strong' chart", () => {
  const who: SheetWho = { sex: 'female', young: false, love: true }
  for (const kind of ['백호', '괴강']) {
    expect(starWords(kind, who, 'ko')).toContain('사주가 세다')
    expect(starWords(kind, who, 'en')).toContain("a 'strong' chart")
  }
})

describe('sheet words', () => {
  it('has clean words for every letter, role, house, sign and planet', () => {
    for (const lang of LANGS) {
      const words = [
        ...STEMS.flatMap((c) => [stemWords(c, lang), stemWords(c, lang, true)]),
        ...BRANCHES.flatMap((c) => [
          branchWords(c, lang),
          branchWords(c, lang, 'element'),
          branchWords(c, lang, 'full'),
        ]),
        ...everybody.flatMap((who) => [
          ...GODS.map((g) => roleWords(g, who, lang)),
          ...GROUPS.flatMap((g) => [groupWords(g, who, lang), everydayWords(g, who, lang)]),
          ...SHEET_PILLARS.map((k) => pillarPlace(k, who, lang)),
          ...Array.from({ length: 12 }, (_, i) => houseTopic(i + 1, who, lang)),
        ]),
        ...SHEET_SIGNS.map((s) => signWords(s, lang)),
        aspectWords('trine', 'Mars', lang),
        bodyWords('MC', lang),
      ]
      for (const w of words) {
        expect(w).toBeTruthy()
        expect(w).not.toMatch(HANJA)
        expect(w).not.toMatch(lang === 'en' ? HANGUL : /[A-Za-z]/)
      }
      expect(new Set(STEMS.map((c) => stemWords(c, lang))).size).toBe(10)
      expect(new Set(BRANCHES.map((c) => branchWords(c, lang))).size).toBe(12)
    }
  })

  it('knows every relation the engine names, and says which ones stay out', () => {
    const said = '천간합 지지육합 지지삼합 반합 지지방합 천간충 지지충 지지형 원진 동일지지'.split(
      ' '
    )
    for (const kind of said) expect(relationWords(kind), kind).toBeTruthy()
    for (const kind of ['지지파', '지지해', '공망']) expect(relationWords(kind)).toBeNull()
    expect(() => relationWords('새 관계')).toThrow(SheetWordError)
  })

  it('counts the everyday word from the self', () => {
    const who = everybody[0]
    const of = (letter: string) => everydayWords(groupOf('甲', letter), who, 'en')
    expect(['乙', '巳', '丑', '申', '子'].map(of)).toEqual([
      'own people',
      'speaking up',
      'pay',
      'duty',
      'rest',
    ])
  })

  it('names a partner only for a known sex, a grown person and a couple', () => {
    const partner = /partner|husband|wife|배우자|남편|아내/
    for (const lang of LANGS)
      for (const who of everybody) {
        const text = [
          ...GODS.map((g) => roleWords(g, who, lang)),
          ...GROUPS.map((g) => groupWords(g, who, lang)),
        ].join(' ')
        expect(partner.test(text), JSON.stringify(who)).toBe(who.love && who.sex !== null)
        expect(partner.test(pillarPlace('day', who, lang))).toBe(who.love)
        if (who.young) expect(text).not.toMatch(/children|boss|coworker|자식|상사|동료/)
      }
    expect(roleWords('정관', { sex: 'female', young: false, love: true }, 'en')).toBe(
      'rules, employer, title, husband or partner'
    )
    expect(roleWords('정재', { sex: 'male', young: false, love: true }, 'ko')).toBe(
      '꾸준한 돈, 월급, 저축, 아내나 배우자'
    )
  })

  it('writes places, dates and clock times once and plainly', () => {
    expect(placedLetter(['day', 'year'], '辛', 'en')).toBe('year and day yin metal')
    expect(placedLetter(['year', 'month', 'time'], '戌', 'en')).toBe('year, month and hour Dog')
    expect(placedLetter(['month', 'time'], '未', 'ko')).toBe('월지·시지 양(미)')
    expect(spanWords('2026-12-06', '2027-01-04', 'en')).toBe('Dec 6, 2026 to Jan 4, 2027')
    expect(spanWords('2027-03-06', '2027-04-04', 'ko')).toBe('2027년 3월 6일~4월 4일')
    expect(dateList(['2026-11-17', '2027-04-06', '2027-10-03'], 'en')).toBe(
      'Nov 17, 2026, Apr 6, Oct 3, 2027'
    )
    expect(dateList(['2026-11-17', '2027-04-06', '2027-10-03'], 'ko')).toBe(
      '2026년 11월 17일, 2027년 4월 6일, 10월 3일'
    )
    expect(
      spanList(
        [
          ['2027-02-09', '2027-03-03'],
          ['2027-12-20', '2028-01-09'],
        ],
        'en'
      )
    ).toBe('Feb 9 to Mar 3, 2027, Dec 20, 2027 to Jan 9, 2028')
    expect(['00:01', '12:00', '23:32'].map((t) => clockWords(t, 'en'))).toEqual([
      '12:01 AM',
      '12:00 PM',
      '11:32 PM',
    ])
    expect(clockWords('12:14', 'ko')).toBe('오후 12시 14분')
  })

  it('leaves out only the line with an unknown word, and logs it', () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined)
    expect(sheetLine('test', () => signWords('Ophiuchus', 'en'))).toEqual([])
    expect(error).toHaveBeenCalledTimes(1)
    expect(sheetLine('test', () => signWords('Leo', 'en'))).toEqual(['Leo'])
    expect(() =>
      sheetLine('test', () => {
        throw new TypeError('a real fault')
      })
    ).toThrow(TypeError)
    error.mockRestore()
  })
})
