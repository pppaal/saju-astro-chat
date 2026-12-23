/**
 * Four transformations 四化 by stem, in the order 祿 權 科 忌. 戊, 庚 and 壬 are disputed between
 * schools, so the table is a named choice. Rules: docs/doctrine/ziwei.md §5.
 */
import { label, named } from './named'
import type { StarId } from './stars'
import type { ZiweiOptions } from '../options'

export const TRANSFORMATIONS = Object.freeze([
  named('lu', '化祿', '화록', 'Hua Lu', 'Wealth'),
  named('quan', '化權', '화권', 'Hua Quan', 'Power'),
  named('ke', '化科', '화과', 'Hua Ke', 'Fame'),
  named('ji', '化忌', '화기', 'Hua Ji', 'Obstacle'),
])

/** Position of each transformation in a row. */
export const LU = 0
export const QUAN = 1
export const KE = 2
export const JI = 3

type Row = readonly [StarId, StarId, StarId, StarId]

const COMMON: readonly Row[] = [
  ['lianzhen', 'pojun', 'wuqu', 'taiyang'],
  ['tianji', 'tianliang', 'ziwei', 'taiyin'],
  ['tiantong', 'tianji', 'wenchang', 'lianzhen'],
  ['taiyin', 'tiantong', 'tianji', 'jumen'],
  ['tanlang', 'taiyin', 'youbi', 'tianji'],
  ['wuqu', 'tanlang', 'tianliang', 'wenqu'],
  ['taiyang', 'wuqu', 'taiyin', 'tiantong'],
  ['jumen', 'taiyang', 'wenqu', 'wenchang'],
  ['tianliang', 'ziwei', 'zuofu', 'wuqu'],
  ['pojun', 'jumen', 'taiyin', 'tanlang'],
]

type TableId = ZiweiOptions['transformations']

/** Rows that replace the common ones. */
const REPLACED: Readonly<Record<TableId, Readonly<Record<number, Row>>>> = {
  common: {},
  zhongzhou: {
    4: ['tanlang', 'taiyin', 'taiyang', 'tianji'],
    6: ['taiyang', 'wuqu', 'tianfu', 'tiantong'],
    8: ['tianliang', 'ziwei', 'tianfu', 'wuqu'],
  },
  gengTongYin: { 6: ['taiyang', 'wuqu', 'tiantong', 'taiyin'] },
}

export const TRANSFORMATION_TABLES = Object.freeze({
  common: label('common', '通行四化', '통용 사화표', 'Common table'),
  zhongzhou: label('zhongzhou', '中州派四化', '중주파 사화표', 'Zhongzhou school table'),
  gengTongYin: label(
    'gengTongYin',
    '庚年天同化科太陰化忌',
    '경간 천동화과·태음화기 표',
    'Table with Harmony as Fame and Moon as Obstacle for stem Geng'
  ),
})

/** Stars that receive 祿 權 科 忌 from `stem`. */
export const transformedStars = (stem: number, table: TableId): Row =>
  REPLACED[table][stem] ?? COMMON[stem]
