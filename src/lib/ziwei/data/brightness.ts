/**
 * Brightness 廟旺. The least settled table (docs/doctrine/ziwei.md §4): show it, never judge by it
 * alone. One character per branch, 子 … 亥; "-" means the source gives no level.
 */
import { named } from './named'
import type { StarId } from './stars'
import type { ZiweiBrightness } from '../types'

const LEVELS = {
  廟: named('miao', '廟', '묘', 'Miao', 'Temple (brightest)'),
  旺: named('wang', '旺', '왕', 'Wang', 'Thriving'),
  得: named('dedi', '得', '득지', 'De Di', 'Settled'),
  利: named('liyi', '利', '이익', 'Li Yi', 'Useful'),
  平: named('pinghe', '平', '평화', 'Ping He', 'Neutral'),
  不: named('budedi', '不', '불득지', 'Bu De Di', 'Unsettled'),
  陷: named('xiandi', '陷', '함지', 'Xian Di', 'Fallen (dimmest)'),
} as const

const isLevel = (c: string): c is keyof typeof LEVELS => c in LEVELS

/** 全書 卷二. */
const MAIN: Partial<Record<StarId, string>> = {
  ziwei: '平廟旺旺得旺廟廟旺旺得旺',
  tianji: '廟陷得旺利平廟陷得旺利平',
  taiyang: '陷不旺廟旺旺旺得得平不陷',
  wuqu: '旺廟得利廟平旺廟得利廟平',
  tiantong: '旺不利平平廟陷不旺平平廟',
  lianzhen: '平利廟平利陷平利廟平利陷',
  tianfu: '廟廟廟得廟得旺廟得旺廟得',
  taiyin: '廟廟旺陷陷陷不不利旺旺廟',
  tanlang: '旺廟平利廟陷旺廟平利廟陷',
  jumen: '旺不廟廟陷旺旺不廟廟陷旺',
  tianxiang: '廟廟廟陷得得廟得廟陷得得',
  tianliang: '廟旺廟廟廟陷廟旺陷得廟陷',
  qisha: '旺廟廟旺廟平旺廟廟旺廟平',
  pojun: '廟旺得陷旺平廟旺得陷旺平',
}
/** Found in one program only, so each level is marked as such. */
const HELPERS: Partial<Record<StarId, string>> = {
  wenchang: '得廟陷利得廟陷利得廟陷利',
  wenqu: '得廟平旺得廟陷旺得廟陷旺',
  huoxing: '陷得廟利陷得廟利陷得廟利',
  lingxing: '陷得廟利陷得廟利陷得廟利',
  qingyang: '陷廟-陷廟-陷廟-陷廟-',
  tuoluo: '-廟陷-廟陷-廟陷-廟陷',
}

const withSource = (source: ZiweiBrightness['source']): Record<string, ZiweiBrightness> =>
  Object.fromEntries(
    Object.entries(LEVELS).map(([key, level]) => [key, Object.freeze({ ...level, source })])
  )
const FROM_TEXT = withSource('quanshu')
const FROM_ONE_PROGRAM = withSource('one-program')

export function brightnessOf(id: StarId, branch: number): ZiweiBrightness | null {
  const main = MAIN[id]?.[branch]
  if (main && isLevel(main)) return FROM_TEXT[main]
  const helper = HELPERS[id]?.[branch]
  return helper && isLevel(helper) ? FROM_ONE_PROGRAM[helper] : null
}
