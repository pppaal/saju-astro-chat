/**
 * birthCopy — 출생 정보 문구(S3): 모든 항목이 ko/en 한 쌍, 영어 쪽에 한글 없음, 자리표시자가 같다.
 * 시간 모름 라벨 · 도움말은 S0b 문구 그대로(엔진: 세 기둥 + placeMask), 옛 '00:00 처리' 문구 없음.
 * 문구 파일 · 출생 시트 · 입력칸 소스에 이모지 · 느낌표가 없다.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import * as copy from '@/components/birth/birthCopy'
import { FIELDS, MISSING_ITEMS, SHEET } from '@/components/birth/birthCopy'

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

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/
const EMOJI = /\p{Extended_Pictographic}/u
const ROOT = path.resolve(__dirname, '../../..')

describe('birthCopy — ko/en 한 쌍', () => {
  it('문구 쌍이 모였다(입력칸 · 시트 · 빠진 칸 항목)', () => {
    expect(pairs.length).toBeGreaterThanOrEqual(45)
    for (const group of ['FIELDS', 'SHEET', 'MISSING_ITEMS']) {
      expect(
        pairs.some(([p]) => p.startsWith(`${group}.`)),
        group
      ).toBe(true)
    }
  })

  it.each(pairs)('%s — ko/en 둘 다 비어 있지 않고, en 에 한글이 없다', (_p, bi) => {
    expect(bi.ko.trim()).not.toBe('')
    expect(bi.en.trim()).not.toBe('')
    expect(bi.en).not.toMatch(HANGUL)
  })

  it.each(pairs)('%s — ko/en 자리표시자가 같고, 이모지 · 느낌표가 없다', (_p, bi) => {
    const keys = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    expect(keys(bi.ko)).toEqual(keys(bi.en))
    for (const s of [bi.ko, bi.en]) {
      expect(s).not.toMatch(EMOJI)
      expect(s).not.toMatch(/!/)
    }
  })

  it('빠진 칸 항목은 저장 검사의 네 칸과 같다', () => {
    expect(Object.keys(MISSING_ITEMS).sort()).toEqual(['city', 'date', 'gender', 'time'])
  })
})

describe('시간 모름 — 엔진과 같은 말(S0b 문구 그대로)', () => {
  it('라벨 · 도움말', () => {
    expect(FIELDS.timeUnknown).toEqual({
      ko: '출생 시간을 몰라요',
      en: "I don't know my birth time",
    })
    expect(FIELDS.timeUnknownHelp).toEqual({
      ko: '연·월·일 세 기둥만 읽어요. 시주, 상승궁, 하우스는 읽지 않아요.',
      en: "We'll read your year, month and day pillars only. No hour pillar, rising sign or houses.",
    })
  })

  it("옛 '00:00 처리' · 'use 00:00' 문구가 없다", () => {
    for (const [p, bi] of pairs) {
      expect(bi.en, p).not.toMatch(/00:00/)
      expect(bi.ko, p).not.toMatch(/00:00/)
    }
  })

  it('브리프 §3.4 문구 — 제목 · 설명 · 성별 · 도시 도움말 · 저장 단추', () => {
    expect(SHEET.title.en).toBe('Your birth details')
    expect(SHEET.sub.en).toBe(
      'Date, time and city set your pillars and chart. Same details, same reading, every time.'
    )
    expect(FIELDS.genderHelp.en).toBe('Sets the direction of your 10-year cycles.')
    expect(FIELDS.cityHelp.en).toBe('Pick your city from the list so we use the right time zone.')
    expect(SHEET.save.en).toBe('Save & start')
    expect(SHEET.stillNeeded.en).toBe('Still needed:')
    // 날짜 고르기 콤보박스 이름(e2e core-product-smoke 정규식).
    expect([FIELDS.year.en, FIELDS.month.en, FIELDS.day.en]).toEqual(['Year', 'Month', 'Day'])
  })
})

describe('출생 시트 소스 — 이모지 없음, console 없음, 빨강 없음', () => {
  it.each([
    'src/components/birth/BirthInfoModal.tsx',
    'src/components/birth/BirthInfoFields.tsx',
    'src/components/birth/birthCopy.ts',
  ])('%s', (file) => {
    const text = readFileSync(path.join(ROOT, file), 'utf8')
    expect(text).not.toMatch(EMOJI)
    expect(text).not.toMatch(/\bconsole\./)
  })

  it('출생 시트 몸통 CSS 는 amber · 빨강을 쓰지 않는다', () => {
    const modal = readFileSync(path.join(ROOT, 'src/components/birth/BirthInfoModal.tsx'), 'utf8')
    expect(modal).not.toMatch(/amber-/)
    expect(modal).not.toMatch(/role="alert"/)
  })
})
