/** Where the planets stood when somebody was born, as words. The astrology half of the report. */

import { clock } from '@/components/personal/birthWords'
import type { ReportData } from '@/components/report/integrated/reportTypes'
import {
  aspectText,
  dignityText,
  houseText,
  planetText,
  signName,
  signTrait,
  type Bilingual,
  type Lang,
} from './labels'
import type { FullReportData } from './typeFacts'

type Astro = ReportData['astro']

/**
 * Without a birth time: a planet that changed sign on that very day has two of them, and the local time
 * it moved. Nobody can say which one is right, so nobody is told just one.
 */
interface TwoSigns {
  from: string
  to: string
  at: string
}
type Planet = (Astro['planets'][number] | Astro['extraPoints'][number]) & { signs?: TwoSigns }

export interface Body {
  key: string
  name: string
  /** 'Self, will, life direction' */
  about: string
  /** 'Aries', 'Aries or Taurus', or '' when it can't be worked out without the birth time. */
  sign: string
  degree: string
  /** 1 to 12, or 0 when it isn't known. */
  house: number
  backwards: boolean
  /** 'In Aries, your Sun comes through as bold and pioneering, …' */
  read: string
  meaning: string
}

export interface House {
  number: number
  name: string
  about: string
  sign: string
  planets: string[]
}

export type AspectGroup = 'together' | 'helps' | 'flows' | 'clashes' | 'faces'

export interface AspectList {
  key: AspectGroup
  meaning: string
  /** The most exact one first. */
  pairs: { a: string; b: string; orb: string }[]
}

export interface Condition {
  planet: string
  sign: string
  /** 'home', 'honored' … the page has the words. */
  tier: string
  meaning: string
}

export interface SkyFacts {
  /** False when the birth time or place is missing: no houses, no rising sign. */
  placesKnown: boolean
  bodies: Body[]
  /** The rising sign: how others first see somebody. */
  first: Body
  /** The highest point: how the world sees somebody. */
  top: Body
  houses: House[]
  aspects: AspectList[]
  conditions: Condition[]
  /** The planets with two signs, by name. */
  undecided: string[]
  byDay: boolean | null
  houseSystem: string
  wheel: {
    /** Where the rising sign starts, 0 to 360, or null. */
    rising: number | null
    top: number | null
    planets: { key: string; name: string; at: number }[]
    lines: { from: string; to: string; kind: 'soft' | 'hard' | 'together' }[]
  }
}

const HOUSE_SYSTEM_KO: Record<string, string> = {
  Placidus: '플라시더스',
  'Whole Sign': '홀사인',
  'Whole-Sign': '홀사인',
  Koch: '코흐',
  'Equal House': '등분하우스',
  Equal: '등분하우스',
  Regiomontanus: '레기오몬타누스',
  Campanus: '캄파누스',
  Porphyry: '포르피리우스',
}

const GROUP_OF: Record<string, AspectGroup> = {
  conjunction: 'together',
  sextile: 'helps',
  trine: 'flows',
  square: 'clashes',
  opposition: 'faces',
}
const GROUPS: readonly AspectGroup[] = ['together', 'flows', 'helps', 'clashes', 'faces']

/** The engine's own name for each planet, where it isn't what people say. */
const NAMES: Record<string, Bilingual> = {
  'True Node': { ko: '노스 노드', en: 'North Node' },
  'Mean Node': { ko: '노스 노드', en: 'North Node' },
}

const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${(!teen && { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10]) || 'th'}`
}

/** What a sign and a place in life do to a planet, in one sentence. */
function readOf(name: string, sign: string, house: number, lang: Lang): string {
  const trait = signTrait(sign, lang)
  if (!trait) return ''
  const where = house > 0 ? houseText(house, lang).first : ''
  if (lang === 'ko') {
    return `${signName(sign, lang)}라 ${name}의 기운이 ${trait} 색으로 드러나${
      where ? `고, ${house}번째 영역(${where})에서 주로 펼쳐져요.` : '요.'
    }`
  }
  return `In ${signName(sign, lang)}, your ${name} comes through as ${trait}${
    where
      ? `, mostly in matters of ${where.charAt(0).toLowerCase()}${where.slice(1)} (${ordinal(house)} house).`
      : '.'
  }`
}

/** What each of the two signs would do to a planet, and what settles it. */
function twoReadOf(name: string, { from, to, at }: TwoSigns, lang: Lang): string {
  const [a, b] = [signName(from, lang), signName(to, lang)]
  const [first, then] = [signTrait(from, lang), signTrait(to, lang)]
  return lang === 'ko'
    ? `태어난 날 ${at}쯤 ${name}의 자리가 ${a}에서 ${b}로 옮겨 갔어요. 그 전에 태어났다면 ${first} 색으로, 그 뒤라면 ${then} 색으로 드러나요. 태어난 시각을 알면 하나로 정해져요.`
    : `Your ${name} moved from ${a} to ${b} at about ${clock(at, lang)} on the day you were born. Born before that, it comes through as ${first}; born after, as ${then}. Your birth time settles which.`
}

/** '01°33′' as people write it: 1°33′. */
const degreeOf = (deg: string): string => deg.replace(/^0(?=\d)/, '')

export function skyFacts({ astro, isMinor }: FullReportData, lang: Lang): SkyFacts {
  const nameOf = ({ name, ko }: { name: string; ko: string }) =>
    NAMES[name]?.[lang] ?? (lang === 'en' ? name : ko)
  const body = (planet: Planet): Body => {
    const name = nameOf(planet)
    const { signs } = planet
    return {
      key: planet.name,
      name,
      ...planetText(planet.name, lang, !!isMinor),
      sign: signs
        ? [signs.from, signs.to]
            .map((sign) => signName(sign, lang))
            .join(lang === 'ko' ? ' 또는 ' : ' or ')
        : signName(planet.sign, lang),
      degree: signs ? '' : degreeOf(planet.deg),
      house: planet.house > 0 ? planet.house : 0,
      backwards: 'retro' in planet && planet.retro,
      read: signs ? twoReadOf(name, signs, lang) : readOf(name, planet.sign, planet.house, lang),
    }
  }
  const angle = (key: string, name: Bilingual, at: Astro['ascendant']): Body => ({
    key,
    name: name[lang],
    ...planetText(key, lang, !!isMinor),
    sign: at.sign ? signName(at.sign, lang) : '',
    degree: degreeOf(at.deg),
    house: 0,
    backwards: false,
    read: at.sign
      ? lang === 'en'
        ? `In ${signName(at.sign, lang)}, it comes through as ${signTrait(at.sign, lang)}.`
        : `${signName(at.sign, lang)}라 ${signTrait(at.sign, lang)} 색으로 드러나요.`
      : '',
  })

  const everyone: Planet[] = [...astro.planets, ...astro.extraPoints]
  const byName = new Map(astro.planets.map((planet) => [planet.name, planet]))
  const seen = astro.aspects.filter(({ a, b }) => byName.has(a) && byName.has(b))
  const placesKnown = !astro.placeUnreliable && astro.houses.length > 0

  return {
    placesKnown,
    bodies: everyone.map(body),
    first: angle('Ascendant', { ko: '첫인상', en: 'First impression' }, astro.ascendant),
    top: angle('MC', { ko: '사회적 위치', en: 'Public face' }, astro.mc),
    houses: Array.from({ length: 12 }, (_, i) => {
      const number = i + 1
      const { name, about } = houseText(number, lang, !!isMinor)
      const cusp = astro.houses.find((house) => house.i === number)
      return {
        number,
        name,
        about,
        sign: cusp ? signName(cusp.sign, lang) : '',
        planets: placesKnown
          ? everyone.filter(({ house }) => house === number).map((planet) => nameOf(planet))
          : [],
      }
    }),
    aspects: GROUPS.map((key) => {
      const own = seen.filter(({ type }) => GROUP_OF[type] === key).sort((x, y) => x.orb - y.orb)
      return {
        key,
        meaning: own.length ? aspectText(own[0].type, lang) : '',
        pairs: own.map(({ a, b, orb }) => ({
          a: nameOf(byName.get(a)!),
          b: nameOf(byName.get(b)!),
          orb: `${orb.toFixed(1)}°`,
        })),
      }
    }).filter(({ pairs }) => pairs.length > 0),
    conditions: astro.dignities.map(({ planet, sign, tier }) => ({
      planet: byName.has(planet) ? nameOf(byName.get(planet)!) : planet,
      sign: signName(sign, lang),
      tier,
      meaning: dignityText(planet, tier, lang),
    })),
    undecided: everyone.filter(({ signs }) => signs).map(nameOf),
    byDay: astro.sect ? astro.sect === 'day' : null,
    houseSystem:
      lang === 'en' ? astro.houseSystem : (HOUSE_SYSTEM_KO[astro.houseSystem] ?? astro.houseSystem),
    wheel: {
      rising: astro.ascendant.lon,
      top: astro.mc.lon,
      planets: astro.planets.map((planet) => ({
        key: planet.name,
        name: nameOf(planet),
        at: planet.lon,
      })),
      lines: seen.map(({ a, b, type }) => ({
        from: a,
        to: b,
        kind:
          type === 'square' || type === 'opposition'
            ? ('hard' as const)
            : type === 'conjunction'
              ? ('together' as const)
              : ('soft' as const),
      })),
    },
  }
}
