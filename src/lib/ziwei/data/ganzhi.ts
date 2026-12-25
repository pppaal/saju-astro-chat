/** Stems, branches and sexagenary pairs with stable ids. */
import { mod10, mod12, sexagenaryOf } from '../cycle'
import type { ZiweiCycleItem, ZiweiPillar } from '../types'

const cycle = (prefix: string, rows: readonly (readonly [string, string, string, string])[]) =>
  Object.freeze(
    rows.map(
      ([hanja, ko, pinyin, en], index): ZiweiCycleItem =>
        Object.freeze({ id: `${prefix}_${pinyin.toLowerCase()}`, ko, en, hanja, pinyin, index })
    )
  )

export const STEMS = cycle('stem', [
  ['甲', '갑', 'Jia', 'Yang Wood'],
  ['乙', '을', 'Yi', 'Yin Wood'],
  ['丙', '병', 'Bing', 'Yang Fire'],
  ['丁', '정', 'Ding', 'Yin Fire'],
  ['戊', '무', 'Wu', 'Yang Earth'],
  ['己', '기', 'Ji', 'Yin Earth'],
  ['庚', '경', 'Geng', 'Yang Metal'],
  ['辛', '신', 'Xin', 'Yin Metal'],
  ['壬', '임', 'Ren', 'Yang Water'],
  ['癸', '계', 'Gui', 'Yin Water'],
])

export const BRANCHES = cycle('branch', [
  ['子', '자', 'Zi', 'Rat'],
  ['丑', '축', 'Chou', 'Ox'],
  ['寅', '인', 'Yin', 'Tiger'],
  ['卯', '묘', 'Mao', 'Rabbit'],
  ['辰', '진', 'Chen', 'Dragon'],
  ['巳', '사', 'Si', 'Snake'],
  ['午', '오', 'Wu', 'Horse'],
  ['未', '미', 'Wei', 'Goat'],
  ['申', '신', 'Shen', 'Monkey'],
  ['酉', '유', 'You', 'Rooster'],
  ['戌', '술', 'Xu', 'Dog'],
  ['亥', '해', 'Hai', 'Pig'],
])

export const stemAt = (index: number): ZiweiCycleItem => STEMS[mod10(index)]
export const branchAt = (index: number): ZiweiCycleItem => BRANCHES[mod12(index)]

export function pillarOf(stemIndex: number, branchIndex: number): ZiweiPillar {
  const stem = stemAt(stemIndex)
  const branch = branchAt(branchIndex)
  return Object.freeze({
    id: `ganzhi_${stem.pinyin}${branch.pinyin}`.toLowerCase(),
    ko: `${stem.ko}${branch.ko}`,
    en: `${stem.en} ${branch.en}`,
    hanja: `${stem.hanja}${branch.hanja}`,
    pinyin: `${stem.pinyin} ${branch.pinyin}`,
    index: sexagenaryOf(stem.index, branch.index),
    stem,
    branch,
  })
}
