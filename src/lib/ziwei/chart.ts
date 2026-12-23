/**
 * Natal chart from a birth moment. Pure: the same moment, gender and options always give the same
 * chart, and nothing here reads the clock. Rules: docs/doctrine/ziwei.md §2-§6, §8.
 */
import { findCombinations } from './combinations'
import { mod12, tigerStem } from './cycle'
import { brightnessOf } from './data/brightness'
import { branchAt, stemAt } from './data/ganzhi'
import { FLIGHT_KINDS, notice } from './data/labels'
import { branchOfPalace, bureauOf, palaceNameAt, PALACES, type PalaceId } from './data/palaces'
import { branchOfStar, type PlacementInput } from './data/placement'
import { RINGS, type RingId } from './data/rings'
import { STAR_IDS, STARS, type StarId } from './data/stars'
import { TRANSFORMATION_TABLES, TRANSFORMATIONS, transformedStars } from './data/transformations'
import { byDirection, decadeStep, type Step } from './direction'
import { ZIWEI_ENGINE_VERSION } from './engineVersion'
import type { ZiweiOptions } from './options'
import type {
  ZiweiBirthMoment,
  ZiweiChart,
  ZiweiChildhoodAge,
  ZiweiDecade,
  ZiweiFlight,
  ZiweiNotice,
  ZiweiPalace,
  ZiweiRing,
  ZiweiStar,
  ZiweiTransformation,
} from './types'

/** Life palace: 寅 + (month − 1) − hour. */
export const lifeBranchOf = (month: number, hour: number): number => mod12(2 + (month - 1) - hour)
/** Body palace: 寅 + (month − 1) + hour. */
export const bodyBranchOf = (month: number, hour: number): number => mod12(2 + (month - 1) + hour)

const LIFE_MASTER_BY_BRANCH: readonly StarId[] = [
  'tanlang',
  'jumen',
  'lucun',
  'wenqu',
  'lianzhen',
  'wuqu',
  'pojun',
  'wuqu',
  'lianzhen',
  'wenqu',
  'lucun',
  'jumen',
]
const BODY_MASTER_BY_YEAR_BRANCH: readonly StarId[] = [
  'huoxing',
  'tianxiang',
  'tianliang',
  'tiantong',
  'wenchang',
  'tianji',
]
/** 童限: palaces for count ages 1-6, used only below the bureau number. */
const CHILDHOOD_PALACES: readonly PalaceId[] = [
  'life',
  'wealth',
  'health',
  'spouse',
  'fortune',
  'career',
]
/** 長生 starts by bureau: 水 and 土 at 申, 木 亥, 金 巳, 火 寅. */
const CHANGSHENG_START: Readonly<Record<number, number>> = { 2: 8, 3: 11, 4: 5, 5: 8, 6: 2 }
/** 將前 starts at the peak of the year branch's trine. */
const JIANGQIAN_START_BY_GROUP = [0, 9, 6, 3] as const

export function castChart(
  birth: ZiweiBirthMoment,
  gender: ZiweiChart['gender'],
  options: ZiweiOptions,
  birthNotices: readonly ZiweiNotice[] = []
): ZiweiChart {
  const yearStem = birth.yearPillar.stem.index
  const yearBranch = birth.yearPillar.branch.index
  const life = lifeBranchOf(birth.month, birth.hour.index)
  const body = bodyBranchOf(birth.month, birth.hour.index)
  const bureau = bureauOf(tigerStem(yearStem, life), life)
  const palaceAt = (branch: number) => palaceNameAt(life, branch)

  /* Stars */
  const placement: PlacementInput = {
    yearStem,
    yearBranch,
    month: birth.month,
    day: birth.lunar.day,
    hour: birth.hour.index,
    lifeBranch: life,
    bodyBranch: body,
    bureau: bureau.number,
    direction: gender ? decadeStep(gender.id, yearStem) : null,
    options,
  }
  const branches = new Map<StarId, number>()
  for (const id of STAR_IDS) {
    const branch = branchOfStar(id, placement)
    if (branch !== null) branches.set(id, branch)
  }
  const natalRow = transformedStars(yearStem, options.transformations)
  const stars = [...branches].map(([id, branch]): ZiweiStar => {
    const carried = natalRow.indexOf(id)
    return {
      ...STARS[id],
      branch: branchAt(branch),
      palace: palaceAt(branch),
      brightness: brightnessOf(id, branch),
      transformation: carried < 0 ? null : TRANSFORMATIONS[carried],
    }
  })

  /* Palaces */
  const starsAt = (branch: number): ZiweiStar[] => stars.filter((s) => s.branch.index === branch)
  const isMain = (s: ZiweiStar): boolean => s.group === 'major'
  const palaces = PALACES.map((name, order): ZiweiPalace => {
    const branch = mod12(life - order)
    const across = mod12(branch + 6)
    const here = starsAt(branch)
    return {
      ...name,
      order,
      stem: stemAt(tigerStem(yearStem, branch)),
      branch: branchAt(branch),
      isBodyPalace: branch === body,
      stars: here,
      borrowed: here.some(isMain)
        ? null
        : { from: palaceAt(across), stars: starsAt(across).filter(isMain) },
      opposite: palaceAt(across).id,
      trines: [palaceAt(branch + 4).id, palaceAt(branch + 8).id],
      neighbours: [palaceAt(branch + 1).id, palaceAt(branch - 1).id],
    }
  })

  /* Transformations */
  const send = (prefix: string, stem: number): ZiweiTransformation[] =>
    transformedStars(stem, options.transformations).map((id, i) => {
      const branch = branches.get(id)
      if (branch === undefined) throw new Error(`transformed star is not placed: ${id}`)
      const change = TRANSFORMATIONS[i]
      const palace = palaceAt(branch)
      return {
        id: `${prefix}:${change.id}`,
        ko: `${STARS[id].ko} ${change.ko} (${palace.ko})`,
        en: `${STARS[id].en}: ${change.en} (${palace.en})`,
        hanja: `${STARS[id].hanja}${change.hanja}`,
        transformation: change,
        star: STARS[id],
        branch: branchAt(branch),
        palace,
      }
    })
  const flights = palaces.flatMap((from) =>
    send(`flight:${from.id}`, from.stem.index).map((sent): ZiweiFlight => {
      const across = sent.branch.index === mod12(from.branch.index + 6)
      const inside = sent.branch.index === from.branch.index
      return {
        ...sent,
        from: PALACES[from.order],
        to: sent.palace,
        kind: FLIGHT_KINDS[inside ? 'self' : across ? 'opposite' : 'other'],
      }
    })
  )

  /* Rings of twelve */
  const ring = (id: RingId, start: number, step: Step): ZiweiRing => ({
    ...RINGS[id].name,
    id,
    items: RINGS[id].items.map((item, i) => {
      const branch = mod12(start + step * i)
      return { ...item, branch: branchAt(branch), palace: palaceAt(branch) }
    }),
  })
  const directed = <T>(compute: (step: Step) => T) =>
    byDirection(gender, options.unspecifiedGender, (g) => decadeStep(g, yearStem), compute)

  /* Periods of life */
  const lunarYearAtAge = (age: number): number => birth.lunar.year + age - 1
  const decadesInOrder = (step: Step): ZiweiDecade[] =>
    PALACES.map((_, i) => {
      const skip = options.decadeStart === 'next-palace' ? step : 0
      const branch = mod12(life + skip + step * i)
      const from = bureau.number + 10 * i
      return {
        id: `decade_${i + 1}`,
        ko: `제${i + 1}대한 (${from}~${from + 9}세)`,
        en: `Ten-year period ${i + 1} (count ages ${from}-${from + 9})`,
        hanja: `第${i + 1}大限`,
        order: i + 1,
        ages: { from, to: from + 9 },
        lunarYears: { from: lunarYearAtAge(from), to: lunarYearAtAge(from + 9) },
        stem: stemAt(tigerStem(yearStem, branch)),
        branch: branchAt(branch),
        palace: palaceAt(branch),
      }
    })
  const childhood = CHILDHOOD_PALACES.slice(0, bureau.number - 1).map(
    (id, i): ZiweiChildhoodAge => {
      const age = i + 1
      const branch = branchOfPalace(life, id)
      return {
        id: `childhood_${age}`,
        ko: `동한 ${age}세`,
        en: `Childhood palace, count age ${age}`,
        hanja: `童限${age}歲`,
        age,
        lunarYear: lunarYearAtAge(age),
        branch: branchAt(branch),
        palace: palaceAt(branch),
      }
    }
  )

  const lucun = branches.get('lucun') ?? 0
  const lifeMasterKey = options.lifeMasterBy === 'birth-year' ? yearBranch : life
  const notices = [...birthNotices]
  if (!branches.has('tianshang')) notices.push(notice('injuryEnvoy'))

  return {
    engineVersion: ZIWEI_ENGINE_VERSION,
    options,
    birth,
    gender,
    bureau,
    lifeBranch: branchAt(life),
    bodyBranch: branchAt(body),
    bodyPalace: palaceAt(body),
    lifeMaster: STARS[LIFE_MASTER_BY_BRANCH[lifeMasterKey]],
    bodyMaster: STARS[BODY_MASTER_BY_YEAR_BRANCH[yearBranch % 6]],
    palaces,
    transformationTable: TRANSFORMATION_TABLES[options.transformations],
    transformations: send('natal', yearStem),
    flights,
    rings: {
      changsheng: directed((step) => ring('changsheng', CHANGSHENG_START[bureau.number], step)),
      boshi: directed((step) => ring('boshi', lucun, step)),
      suiqian: ring('suiqian', yearBranch, 1),
      jiangqian: ring('jiangqian', JIANGQIAN_START_BY_GROUP[yearBranch % 4], 1),
    },
    childhood,
    decades: directed(decadesInOrder),
    combinations: findCombinations({ lifeBranch: life, branches, transformed: natalRow }),
    notices,
  }
}
