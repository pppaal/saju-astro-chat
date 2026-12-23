/**
 * What every period chart shares: twelve palaces counted from its own life palace, four
 * transformations from its own stem, and the moving stars. Rules: docs/doctrine/ziwei.md §7.
 */
import { branchAt } from './data/ganzhi'
import { notice } from './data/labels'
import { palaceNameAt, PALACES } from './data/palaces'
import {
  hongluanBranch,
  lucunBranch,
  qingyangBranch,
  tiankuiBranch,
  tianmaBranch,
  tianxiBranch,
  tianyueBranch,
  tuoluoBranch,
} from './data/placement'
import { STARS } from './data/stars'
import { TRANSFORMATIONS, transformedStars } from './data/transformations'
import type {
  ZiweiChart,
  ZiweiLabel,
  ZiweiLayer,
  ZiweiMovingStar,
  ZiweiPillar,
  ZiweiScope,
} from './types'

/** 流昌 and 流曲 have their own stem tables; the other moving stars use the natal rules. */
const MOVING_CHANG_BY_STEM = [5, 6, 8, 9, 8, 9, 11, 0, 2, 3] as const
const MOVING_QU_BY_STEM = [9, 8, 6, 5, 6, 5, 3, 2, 0, 11] as const

interface LayerSpec<S extends ZiweiScope> {
  scope: S
  label: ZiweiLabel
  /** Branch of the period's life palace. */
  life: number
  pillar: ZiweiPillar
  dates: ZiweiLayer['dates']
  inLeapMonth?: boolean
}

export function buildLayer<S extends ZiweiScope>(
  chart: ZiweiChart,
  spec: LayerSpec<S>
): ZiweiLayer & { readonly scope: S } {
  const { life, pillar } = spec
  const natal = (branch: number) => palaceNameAt(chart.lifeBranch.index, branch)
  const layered = (branch: number) => palaceNameAt(life, branch)
  const starBranch = new Map(
    chart.palaces.flatMap((p) => p.stars.map((s) => [s.id, p.branch.index] as const))
  )
  const stem = pillar.stem.index
  const branch = pillar.branch.index
  const { kuiYue, transformations } = chart.options

  const moving = (
    id: string,
    hanja: string,
    ko: string,
    en: string,
    at: number
  ): ZiweiMovingStar => ({
    id: `moving_${id}`,
    ko: `유${ko}`,
    en: `Moving ${en}`,
    hanja: `流${hanja}`,
    branch: branchAt(at),
    natalPalace: natal(at),
    layerPalace: layered(at),
  })

  return {
    ...spec.label,
    scope: spec.scope,
    lifeBranch: branchAt(life),
    natalPalace: natal(life),
    pillar,
    palaces: PALACES.map((name, i) => ({
      ...name,
      branch: branchAt(life - i),
      natalPalace: natal(life - i),
    })),
    transformations: transformedStars(stem, transformations).map((id, i) => {
      const at = starBranch.get(id)
      if (at === undefined) throw new Error(`transformed star is not placed: ${id}`)
      const change = TRANSFORMATIONS[i]
      return {
        id: `${spec.label.id}:${change.id}`,
        ko: `${STARS[id].ko} ${change.ko} (${natal(at).ko})`,
        en: `${STARS[id].en}: ${change.en} (${natal(at).en})`,
        hanja: `${STARS[id].hanja}${change.hanja}`,
        transformation: change,
        star: STARS[id],
        branch: branchAt(at),
        palace: natal(at),
        layerPalace: layered(at),
      }
    }),
    movingStars: [
      moving('lu', '祿', '록', 'Stored Wealth', lucunBranch(stem)),
      moving('yang', '羊', '양', 'Ram Blade', qingyangBranch(stem)),
      moving('tuo', '陀', '타', 'Spinning Top', tuoluoBranch(stem)),
      moving('kui', '魁', '괴', 'Day Noble', tiankuiBranch(stem, kuiYue)),
      moving('yue', '鉞', '월', 'Night Noble', tianyueBranch(stem, kuiYue)),
      moving('chang', '昌', '창', 'Literary Brilliance', MOVING_CHANG_BY_STEM[stem]),
      moving('qu', '曲', '곡', 'Literary Song', MOVING_QU_BY_STEM[stem]),
      moving('ma', '馬', '마', 'Sky Horse', tianmaBranch(branch)),
      moving('luan', '鸞', '란', 'Red Phoenix', hongluanBranch(branch)),
      moving('xi', '喜', '희', 'Sky Joy', tianxiBranch(branch)),
    ],
    dates: spec.dates,
    confidence: spec.inLeapMonth ? 'low' : 'normal',
    notices: spec.inLeapMonth ? [notice('leapTarget')] : [],
  }
}
