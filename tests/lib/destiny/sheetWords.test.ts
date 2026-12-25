/** The word table of the counselor's tables: complete, in both languages, clean letters. */
import { describe, expect, it, vi } from 'vitest'
import {
  bodyWords,
  branchWords,
  clockWords,
  signWords,
  stemWords,
  type SheetLang,
} from '@/lib/destiny/sheetWords'
import { sheetLine } from '@/lib/destiny/sheetRows'
import { logger } from '@/lib/logger'

const LANGS: SheetLang[] = ['en', 'ko']
const STEMS = [...'甲乙丙丁戊己庚辛壬癸']
const BRANCHES = [...'子丑寅卯辰巳午未申酉戌亥']
const SIGNS =
  'Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces'
const HANJA = /[\u2e80-\u9fff\uf900-\ufaff]/
const HANGUL = /[\uac00-\ud7a3]/

describe('sheet words', () => {
  it('has clean words for every letter, sign and planet', () => {
    for (const lang of LANGS) {
      const words = [
        ...STEMS.map((c) => stemWords(c, lang)),
        ...BRANCHES.map((c) => branchWords(c, lang)),
        ...SIGNS.split(' ').map((s) => signWords(s, lang)),
        bodyWords('MC', lang),
      ]
      for (const w of words) {
        expect(w).toBeTruthy()
        expect(w).not.toMatch(HANJA)
        expect(w).not.toMatch(lang === 'en' ? HANGUL : /[A-Za-z]/)
      }
      expect(new Set(words).size).toBe(words.length)
    }
  })

  it('writes clock times plainly', () => {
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
