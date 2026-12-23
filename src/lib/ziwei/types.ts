/**
 * Output shapes of the Zi Wei Dou Shu engine. Everything is plain JSON data. Every item carries a
 * stable `id` plus Korean, English and hanja names; compare ids, not names (several stars share one
 * Korean reading).
 */
import type { PalaceId } from './data/palaces'
import type { RingId } from './data/rings'
import type { StarId } from './data/stars'
import type { ZiweiOptions } from './options'

export interface ZiweiLabel<I extends string = string> {
  readonly id: I
  readonly ko: string
  readonly en: string
  readonly hanja: string
}
export interface ZiweiName<I extends string = string> extends ZiweiLabel<I> {
  readonly pinyin: string
}

/** A stem (甲=0) or a branch (子=0). */
export interface ZiweiCycleItem extends ZiweiName {
  readonly index: number
}
export interface ZiweiPillar extends ZiweiCycleItem {
  readonly stem: ZiweiCycleItem
  readonly branch: ZiweiCycleItem
}

export type ZiweiStarGroup = 'major' | 'helper' | 'difficult' | 'minor'
export interface ZiweiStarName<I extends string = StarId> extends ZiweiName<I> {
  readonly group: ZiweiStarGroup
}
export type ZiweiPalaceName<I extends string = PalaceId> = ZiweiName<I>

export interface ZiweiBureau extends ZiweiName {
  /** Also the count age at which the first ten-year period starts. */
  readonly number: 2 | 3 | 4 | 5 | 6
}

/* ---------- Birth ---------- */

/** Same fields, meanings and defaults as the arguments of `calculateSajuData`. */
export interface ZiweiBirthInput {
  /** 'YYYY-MM-DD', solar or lunar as `calendarType` says. */
  readonly birthDate: string
  /** 'HH:MM' (24 h or AM/PM). Blank means the time is not known. */
  readonly birthTime: string | null | undefined
  /** True when the time is not known, even if `birthTime` still holds a value. */
  readonly timeUnknown?: boolean | null
  /** 'male' or 'female', also as 'M' or 'F'. Anything else means it is not given. */
  readonly gender: string | null | undefined
  /** Default 'solar'. */
  readonly calendarType?: 'solar' | 'lunar'
  /** Lunar input only: the month is a leap month. */
  readonly lunarLeap?: boolean
  /** IANA zone of the birthplace. An unusable name becomes the saju base zone, with a notice. */
  readonly timezone: string
  /**
   * Birthplace longitude, east positive. Missing = the zone's reference longitude. One that cannot
   * belong to the zone is replaced by it, with a notice.
   */
  readonly longitude?: number | null
}

export interface ZiweiLunarDate extends ZiweiLabel {
  readonly year: number
  readonly month: number
  readonly day: number
  readonly leap: boolean
  readonly calendar: ZiweiOptions['lunarCalendar']
}

/** Something the reader should know about this result. The result itself is not changed by it. */
export interface ZiweiNotice extends ZiweiLabel {
  readonly facts: Readonly<Record<string, string | number | boolean>>
}

export interface ZiweiBirthMoment {
  /** Birth instant in UTC, ISO 8601. The same instant saju and astrology use. */
  readonly instant: string
  readonly timezone: string
  /** Solar civil date at the birthplace. */
  readonly civilDate: string
  /** Solar date whose lunar date the chart uses. One day on for a birth after 23:00. */
  readonly chartDate: string
  /** Clock reading the hour was taken from, 'HH:MM', on the basis in `options.timeBasis`. */
  readonly solarTime: string
  readonly hour: ZiweiCycleItem
  readonly lunar: ZiweiLunarDate
  /** Lunar month 1-12 after the leap-month rule. Every month rule reads this one. */
  readonly month: number
  readonly yearPillar: ZiweiPillar
}

/* ---------- Direction-dependent parts ---------- */

export interface ZiweiDirected<T> {
  readonly direction: ZiweiLabel<'forward' | 'backward'>
  /** The gender this direction belongs to in this chart. */
  readonly gender: ZiweiLabel<'male' | 'female'>
  readonly value: T
}
/**
 * A part whose direction needs the gender. Without one it is withheld, or both directions come
 * back labelled when `options.unspecifiedGender` is 'both'. It is never chosen silently.
 */
export type ZiweiByDirection<T> =
  | ({ readonly status: 'known' } & ZiweiDirected<T>)
  | {
      readonly status: 'both'
      readonly reason: ZiweiLabel
      readonly forward: ZiweiDirected<T>
      readonly backward: ZiweiDirected<T>
    }
  | { readonly status: 'withheld'; readonly reason: ZiweiLabel; readonly value: null }

/* ---------- Natal chart ---------- */

export interface ZiweiStar extends ZiweiStarName {
  readonly branch: ZiweiCycleItem
  readonly palace: ZiweiPalaceName
  readonly brightness: ZiweiName | null
  /** Birth-year transformation this star carries, if any. */
  readonly transformation: ZiweiName | null
}

export interface ZiweiPalace extends ZiweiPalaceName {
  /** 0 = life … 11 = parents. */
  readonly order: number
  readonly stem: ZiweiCycleItem
  readonly branch: ZiweiCycleItem
  /** The body palace 身宮 falls here. */
  readonly isBodyPalace: boolean
  readonly stars: readonly ZiweiStar[]
  /** No main star here: the opposite palace's main stars, read as borrowed. Otherwise null. */
  readonly borrowed: {
    readonly from: ZiweiPalaceName
    readonly stars: readonly ZiweiStar[]
  } | null
  /** 三方四正 and 夾, as palace ids. */
  readonly opposite: PalaceId
  readonly trines: readonly [PalaceId, PalaceId]
  readonly neighbours: readonly [PalaceId, PalaceId]
}

export interface ZiweiTransformation extends ZiweiLabel {
  readonly transformation: ZiweiName
  readonly star: ZiweiStarName
  readonly branch: ZiweiCycleItem
  /** Natal palace that holds the star. */
  readonly palace: ZiweiPalaceName
}

/** 飛化: one palace's own stem sends a transformation to the palace that holds the star. */
export interface ZiweiFlight extends ZiweiTransformation {
  readonly from: ZiweiPalaceName
  readonly to: ZiweiPalaceName
  /** `self` = lands in the sending palace, `opposite` = sent across, `other` = anywhere else. */
  readonly kind: ZiweiLabel<'self' | 'opposite' | 'other'>
}

export interface ZiweiRingItem extends ZiweiName {
  readonly branch: ZiweiCycleItem
  readonly palace: ZiweiPalaceName
}
export interface ZiweiRing extends ZiweiName {
  readonly id: RingId
  readonly items: readonly ZiweiRingItem[]
}

export interface ZiweiDecade extends ZiweiLabel {
  /** 1-12. */
  readonly order: number
  /** Count ages (세는나이), both included. */
  readonly ages: { readonly from: number; readonly to: number }
  /** Lunar years, both included. */
  readonly lunarYears: { readonly from: number; readonly to: number }
  readonly stem: ZiweiCycleItem
  readonly branch: ZiweiCycleItem
  readonly palace: ZiweiPalaceName
}

/** 童限: the palace read for one age before the first ten-year period. Not a ten-year period. */
export interface ZiweiChildhoodAge extends ZiweiLabel {
  readonly age: number
  readonly lunarYear: number
  readonly branch: ZiweiCycleItem
  readonly palace: ZiweiPalaceName
}

/* ---------- Combinations ---------- */

export type ZiweiPlace = 'self' | 'opposite' | 'trine' | 'flank' | 'elsewhere'

/** One thing that made a combination true, or that hits it. */
export interface ZiweiCombinationFact extends ZiweiLabel {
  /** Null when the fact is about the life palace itself (its branch, or having no main star). */
  readonly star: ZiweiStarName | null
  readonly transformation: ZiweiName | null
  readonly branch: ZiweiCycleItem
  readonly palace: ZiweiPalaceName
  /** Seen from the life palace. */
  readonly place: ZiweiPlace
}

export interface ZiweiCombination extends ZiweiName {
  readonly kind: ZiweiLabel<'good' | 'hard' | 'mixed' | 'structure'>
  /** Only a good combination can be broken. */
  readonly status: ZiweiLabel<'formed' | 'broken'>
  /** How far the condition was checked. This is the weakest table in the engine. */
  readonly evidence: ZiweiLabel<'condition-seen' | 'name-seen' | 'common-definition'>
  /** Share of random charts that have it, in percent. A high share is not news. */
  readonly foundInPctOfCharts: number
  readonly formedBy: readonly ZiweiCombinationFact[]
  /** Difficult stars and the obstacle in the life palace or in a palace that forms it. */
  readonly hitBy: readonly ZiweiCombinationFact[]
}

/* ---------- Results ---------- */

export interface ZiweiChart {
  readonly engineVersion: number
  readonly options: ZiweiOptions
  readonly birth: ZiweiBirthMoment
  /** Null when no gender, `other` or `prefer_not` was given. */
  readonly gender: ZiweiLabel<'male' | 'female'> | null
  readonly bureau: ZiweiBureau
  readonly lifeBranch: ZiweiCycleItem
  readonly bodyBranch: ZiweiCycleItem
  /** Natal palace that the body palace shares. */
  readonly bodyPalace: ZiweiPalaceName
  readonly lifeMaster: ZiweiStarName
  readonly bodyMaster: ZiweiStarName
  /** Life first, then in palace order. */
  readonly palaces: readonly ZiweiPalace[]
  readonly transformationTable: ZiweiLabel
  /** Birth-year transformations 生年四化. */
  readonly transformations: readonly ZiweiTransformation[]
  /** Palace-stem transformations 飛化, 12 palaces × 4. */
  readonly flights: readonly ZiweiFlight[]
  readonly rings: {
    readonly changsheng: ZiweiByDirection<ZiweiRing>
    readonly boshi: ZiweiByDirection<ZiweiRing>
    readonly suiqian: ZiweiRing
    readonly jiangqian: ZiweiRing
  }
  readonly childhood: readonly ZiweiChildhoodAge[]
  readonly decades: ZiweiByDirection<readonly ZiweiDecade[]>
  readonly combinations: readonly ZiweiCombination[]
  readonly notices: readonly ZiweiNotice[]
}

/** One 時辰 an unknown birth time could be. A possibility, not a chart to read. */
export interface ZiweiCandidate extends ZiweiLabel {
  /** Birthplace clock on the birth date, 'HH:MM'. `to` is not included; '24:00' ends the day. */
  readonly clock: { readonly from: string; readonly to: string }
  readonly hour: ZiweiCycleItem
  readonly chartDate: string
  readonly lunar: ZiweiLunarDate
  readonly lifeBranch: ZiweiCycleItem
  readonly bureau: ZiweiBureau
  readonly ziweiBranch: ZiweiCycleItem
}

/** What stays the same whatever the birth hour was, and what stays open. */
export interface ZiweiTrueForAllHours {
  readonly yearPillar: ZiweiPillar | null
  readonly bodyMaster: ZiweiStarName | null
  /** Which star carries which birth-year transformation. The palace is not known. */
  readonly transformations:
    | readonly { readonly transformation: ZiweiName; readonly star: ZiweiStarName }[]
    | null
  /** Stars on the same branch in every candidate. The palace on that branch is not known. */
  readonly starBranches: readonly {
    readonly star: ZiweiStarName
    readonly branch: ZiweiCycleItem
  }[]
  /** Open questions: every value that is still possible. */
  readonly possible: {
    readonly lunarDates: readonly ZiweiLunarDate[]
    readonly hours: readonly ZiweiCycleItem[]
    readonly lifeBranches: readonly ZiweiCycleItem[]
    readonly bureaus: readonly ZiweiBureau[]
    readonly ziweiBranches: readonly ZiweiCycleItem[]
  }
}

export interface ZiweiNeedsBirthHour {
  readonly status: 'needs-birth-hour'
  readonly engineVersion: number
  readonly options: ZiweiOptions
  readonly chart: null
  readonly reason: ZiweiLabel
  readonly trueForAllHours: ZiweiTrueForAllHours
  readonly notices: readonly ZiweiNotice[]
}

export type ZiweiResult =
  | { readonly status: 'ok'; readonly chart: ZiweiChart }
  | ZiweiNeedsBirthHour

/* ---------- Period charts ---------- */

export type ZiweiScope = 'decade' | 'year' | 'month' | 'day' | 'hour'

export interface ZiweiLayerPalace extends ZiweiPalaceName {
  readonly branch: ZiweiCycleItem
  /** Natal palace on the same branch. */
  readonly natalPalace: ZiweiPalaceName
}
export interface ZiweiLayerTransformation extends ZiweiTransformation {
  /** This period's palace on the star's branch. `palace` is the natal one. */
  readonly layerPalace: ZiweiPalaceName
}
export interface ZiweiMovingStar extends ZiweiLabel {
  readonly branch: ZiweiCycleItem
  readonly natalPalace: ZiweiPalaceName
  readonly layerPalace: ZiweiPalaceName
}

/** A period laid over the natal chart: its own life palace, palaces, transformations and stars. */
export interface ZiweiLayer extends ZiweiLabel {
  readonly scope: ZiweiScope
  /** Branch where this period's life palace sits. */
  readonly lifeBranch: ZiweiCycleItem
  readonly natalPalace: ZiweiPalaceName
  /**
   * The period's own stem and branch. For a month, day or hour this branch is a different thing
   * from `lifeBranch`: never print one as the other.
   */
  readonly pillar: ZiweiPillar
  readonly palaces: readonly ZiweiLayerPalace[]
  readonly transformations: readonly ZiweiLayerTransformation[]
  readonly movingStars: readonly ZiweiMovingStar[]
  /** Solar dates, both included. Null where the lunar table has ended (after 2050). */
  readonly dates: { readonly from: string | null; readonly to: string | null }
  /** `low` inside a leap month, where the sources count differently. */
  readonly confidence: 'normal' | 'low'
  readonly notices: readonly ZiweiNotice[]
}

/** 小限: a second yearly palace, counted by age. Not the year chart. */
export interface ZiweiMinorYear extends ZiweiLabel {
  readonly age: number
  readonly branch: ZiweiCycleItem
  readonly palace: ZiweiPalaceName
}

export interface ZiweiYearLayer extends ZiweiLayer {
  readonly scope: 'year'
  readonly lunarYear: number
  /** Count age (세는나이) in this lunar year. Saju shows the international age: label it. */
  readonly countAge: number
  readonly minorYear: ZiweiByDirection<ZiweiMinorYear>
  /** UTC instant when the saju year of the same number starts (입춘). Null outside its table. */
  readonly sajuYearStartsAt: string | null
}
export interface ZiweiMonthLayer extends ZiweiLayer {
  readonly scope: 'month'
  readonly lunarYear: number
  readonly month: number
}
export interface ZiweiDayLayer extends ZiweiLayer {
  readonly scope: 'day'
  readonly date: string
  readonly lunar: ZiweiLunarDate
}
export interface ZiweiHourLayer extends ZiweiLayer {
  readonly scope: 'hour'
  /** Day this hour belongs to. 子 begins at 23:00 of the evening before. */
  readonly date: string
  readonly hour: ZiweiCycleItem
}
export interface ZiweiDecadeLayer extends ZiweiLayer {
  readonly scope: 'decade'
  readonly decade: ZiweiDecade
}

/** Where an age falls. Before the first period there is a childhood palace, not a chart. */
export type ZiweiDecadeAt =
  | { readonly phase: 'decade'; readonly countAge: number; readonly layer: ZiweiDecadeLayer }
  | {
      readonly phase: 'childhood'
      readonly countAge: number
      readonly childhood: ZiweiChildhoodAge
    }
  | { readonly phase: 'after-last'; readonly countAge: number }

export interface ZiweiLayers {
  readonly date: string
  readonly lunar: ZiweiLunarDate
  readonly decade: ZiweiByDirection<ZiweiDecadeAt>
  readonly year: ZiweiYearLayer
  readonly month: ZiweiMonthLayer
  readonly day: ZiweiDayLayer
}
export interface ZiweiLayersNow extends ZiweiLayers {
  /** Taken from the sun over the reader, so late in the evening it belongs to the next day. */
  readonly hour: ZiweiHourLayer
  /** What was replaced to read the reader's place. */
  readonly notices: readonly ZiweiNotice[]
}
