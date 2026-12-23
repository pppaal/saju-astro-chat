/**
 * Where each star goes. One rule per star, in branches (子=0). Rules, sources and disputes:
 * docs/doctrine/ziwei.md §3.
 */
import { mod12 } from '../cycle'
import { branchOfPalace } from './palaces'
import type { StarId } from './stars'
import type { ZiweiOptions } from '../options'

export interface PlacementInput {
  yearStem: number
  yearBranch: number
  /** Lunar month 1-12 after the leap-month rule. */
  month: number
  /** Lunar day 1-30. */
  day: number
  /** 時辰, 子=0 … 亥=11. */
  hour: number
  lifeBranch: number
  bodyBranch: number
  /** Bureau number 2-6. */
  bureau: number
  /** Direction of the ten-year periods: 1 forward, -1 backward, null when gender is not given. */
  direction: 1 | -1 | null
  options: ZiweiOptions
}

type Rule = (c: PlacementInput) => number | null

/** 紫微: smallest x ≥ 0 that makes day + x a multiple of the bureau, then the 寅 count. */
export function ziweiBranchOf(bureau: number, day: number): number {
  const add = (bureau - (day % bureau)) % bureau
  const quotient = (day + add) / bureau
  return mod12(2 + quotient - 1 + (add % 2 === 1 ? -add : add))
}

/** 天府 mirrors 紫微 across the 寅-申 line. */
export const tianfuBranchOf = (ziweiBranch: number): number => mod12(4 - ziweiBranch)

const fromZiwei =
  (offset: number): Rule =>
  (c) =>
    ziweiBranchOf(c.bureau, c.day) + offset
const fromTianfu =
  (offset: number): Rule =>
  (c) =>
    tianfuBranchOf(ziweiBranchOf(c.bureau, c.day)) + offset

const LUCUN_BY_STEM = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0] as const
const TIANKUI_BY_STEM = [1, 0, 11, 11, 1, 0, 1, 6, 3, 3] as const
const TIANYUE_BY_STEM = [7, 8, 9, 9, 7, 8, 7, 2, 5, 5] as const
/** 全書 e-text: 丙丁 亥戌, 辛 寅午. The other stems are the same. */
const TIANKUI_QUANSHU: Readonly<Record<number, number>> = { 7: 2 }
const TIANYUE_QUANSHU: Readonly<Record<number, number>> = { 2: 10, 3: 10, 7: 6 }
const TIANGUAN_BY_STEM = [7, 4, 5, 2, 3, 9, 11, 9, 10, 6] as const
const TIANFU_LUCK_BY_STEM = [9, 8, 0, 11, 3, 2, 6, 5, 6, 5] as const
const TIANCHU_BY_STEM = [5, 6, 0, 5, 6, 8, 2, 6, 9, 11] as const
const JIEKONG_BY_STEM = [8, 7, 4, 3, 0, 9, 6, 5, 2, 1] as const
/** By branch group, in branch order 申子辰·巳酉丑·寅午戌·亥卯未 (branch mod 4). */
const TIANMA_BY_GROUP = [2, 11, 8, 5] as const
const HUOXING_START_BY_GROUP = [2, 3, 1, 9] as const
const LINGXING_START_BY_GROUP = [10, 10, 3, 10] as const
const JIESHEN_BY_MONTH = [8, 8, 10, 10, 0, 0, 2, 2, 4, 4, 6, 6] as const
const TIANWU_BY_MONTH = [5, 8, 2, 11] as const
const TIANYUE_ILL_BY_MONTH = [10, 5, 4, 2, 7, 3, 11, 7, 2, 6, 10, 2] as const
const FEILIAN_BY_BRANCH = [8, 9, 10, 5, 6, 7, 2, 3, 4, 11, 0, 1] as const
const DAHAO_BY_BRANCH = [7, 6, 9, 8, 11, 10, 1, 0, 3, 2, 5, 4] as const

/** 亥子丑 · 寅卯辰 · 巳午未 · 申酉戌, the season group used by 孤辰 and 寡宿. */
const seasonOf = (branch: number): number => Math.floor(mod12(branch + 1) / 3)

// Rules that a period chart reuses with its own stem and branch (§7).
export const lucunBranch = (stem: number): number => LUCUN_BY_STEM[stem]
export const qingyangBranch = (stem: number): number => mod12(LUCUN_BY_STEM[stem] + 1)
export const tuoluoBranch = (stem: number): number => mod12(LUCUN_BY_STEM[stem] - 1)
export const tiankuiBranch = (stem: number, table: ZiweiOptions['kuiYue']): number =>
  (table === 'quanshu' ? TIANKUI_QUANSHU[stem] : undefined) ?? TIANKUI_BY_STEM[stem]
export const tianyueBranch = (stem: number, table: ZiweiOptions['kuiYue']): number =>
  (table === 'quanshu' ? TIANYUE_QUANSHU[stem] : undefined) ?? TIANYUE_BY_STEM[stem]
export const tianmaBranch = (branch: number): number => TIANMA_BY_GROUP[branch % 4]
export const hongluanBranch = (branch: number): number => mod12(3 - branch)
export const tianxiBranch = (branch: number): number => mod12(9 - branch)

const zuofu = (c: PlacementInput): number => 4 + (c.month - 1)
const youbi = (c: PlacementInput): number => 10 - (c.month - 1)
const wenchang = (c: PlacementInput): number => 10 - c.hour
const wenqu = (c: PlacementInput): number => 4 + c.hour

/** Main void cell: in the pair left out of the year's ten, the one that shares its yin or yang. */
const xunkong = (c: PlacementInput): number => {
  const firstBranchOfTen = mod12(c.yearBranch - c.yearStem)
  return mod12(firstBranchOfTen + 10) + (c.yearStem % 2)
}
/** The other cell of a void pair 子丑, 寅卯 … */
const pairOf = (branch: number): number => (branch % 2 === 0 ? branch + 1 : branch - 1)

/** 中州派 swaps 天傷 and 天使 for yang-year women and yin-year men, so it needs the gender. */
const injuryOrEnvoy =
  (fixed: 'friends' | 'health', swapped: 'friends' | 'health'): Rule =>
  (c) => {
    if (c.options.tianshangTianshi === 'fixed') return branchOfPalace(c.lifeBranch, fixed)
    if (c.direction === null) return null
    return branchOfPalace(c.lifeBranch, c.direction === 1 ? fixed : swapped)
  }

const RULES: Readonly<Record<StarId, Rule>> = {
  ziwei: fromZiwei(0),
  tianji: fromZiwei(-1),
  taiyang: fromZiwei(-3),
  wuqu: fromZiwei(-4),
  tiantong: fromZiwei(-5),
  lianzhen: fromZiwei(-8),
  tianfu: fromTianfu(0),
  taiyin: fromTianfu(1),
  tanlang: fromTianfu(2),
  jumen: fromTianfu(3),
  tianxiang: fromTianfu(4),
  tianliang: fromTianfu(5),
  qisha: fromTianfu(6),
  pojun: fromTianfu(10),

  zuofu,
  youbi,
  wenchang,
  wenqu,
  tiankui: (c) => tiankuiBranch(c.yearStem, c.options.kuiYue),
  tianyue_noble: (c) => tianyueBranch(c.yearStem, c.options.kuiYue),
  lucun: (c) => lucunBranch(c.yearStem),
  // Month 1 is 寅, so the month's branch is month + 1.
  tianma: (c) =>
    tianmaBranch(c.options.tianmaBy === 'birth-month' ? mod12(c.month + 1) : c.yearBranch),

  qingyang: (c) => qingyangBranch(c.yearStem),
  tuoluo: (c) => tuoluoBranch(c.yearStem),
  huoxing: (c) => HUOXING_START_BY_GROUP[c.yearBranch % 4] + c.hour,
  lingxing: (c) => LINGXING_START_BY_GROUP[c.yearBranch % 4] + c.hour,
  dikong: (c) => 11 - c.hour,
  dijie: (c) => 11 + c.hour,

  tianxing: (c) => 9 + (c.month - 1),
  tianyao: (c) => 1 + (c.month - 1),
  jieshen_month: (c) => JIESHEN_BY_MONTH[c.month - 1],
  tianwu: (c) => TIANWU_BY_MONTH[(c.month - 1) % 4],
  tianyue_ill: (c) => TIANYUE_ILL_BY_MONTH[c.month - 1],
  yinsha: (c) => 2 - 2 * (c.month - 1),
  taifu: (c) => 6 + c.hour,
  fenggao: (c) => 2 + c.hour,
  santai: (c) => zuofu(c) + (c.day - 1),
  bazuo: (c) => youbi(c) - (c.day - 1),
  enguang: (c) => wenchang(c) + (c.day - 1) - 1,
  tiangui: (c) => wenqu(c) + (c.day - 1) - 1,
  tianguan: (c) => TIANGUAN_BY_STEM[c.yearStem],
  tianfu_luck: (c) => TIANFU_LUCK_BY_STEM[c.yearStem],
  tianchu: (c) => TIANCHU_BY_STEM[c.yearStem],
  jiekong: (c) => JIEKONG_BY_STEM[c.yearStem],
  jiekong_aux: (c) => pairOf(JIEKONG_BY_STEM[c.yearStem]),
  xunkong,
  xunkong_aux: (c) => pairOf(xunkong(c)),
  hongluan: (c) => hongluanBranch(c.yearBranch),
  tianxi: (c) => tianxiBranch(c.yearBranch),
  tianku: (c) => 6 - c.yearBranch,
  tianxu: (c) => 6 + c.yearBranch,
  longchi: (c) => 4 + c.yearBranch,
  fengge: (c) => 10 - c.yearBranch,
  guchen: (c) => [2, 5, 8, 11][seasonOf(c.yearBranch)],
  guasu: (c) => [10, 1, 4, 7][seasonOf(c.yearBranch)],
  huagai: (c) => [4, 1, 10, 7][c.yearBranch % 4],
  xianchi: (c) => [9, 6, 3, 0][c.yearBranch % 4],
  posui: (c) => [5, 1, 9][c.yearBranch % 3],
  feilian: (c) => FEILIAN_BY_BRANCH[c.yearBranch],
  tiande: (c) => 9 + c.yearBranch,
  yuede: (c) => 5 + c.yearBranch,
  tiankong: (c) => 1 + c.yearBranch,
  nianjie: (c) => 10 - c.yearBranch,
  jiesha: (c) => [5, 2, 11, 8][c.yearBranch % 4],
  dahao: (c) => DAHAO_BY_BRANCH[c.yearBranch],
  tiancai: (c) => c.lifeBranch + c.yearBranch,
  tianshou: (c) => c.bodyBranch + c.yearBranch,
  tianshang: injuryOrEnvoy('friends', 'health'),
  tianshi: injuryOrEnvoy('health', 'friends'),
}

/** Branch of one star, or null when the chosen school needs a gender that was not given. */
export function branchOfStar(id: StarId, input: PlacementInput): number | null {
  const branch = RULES[id](input)
  return branch === null ? null : mod12(branch)
}
