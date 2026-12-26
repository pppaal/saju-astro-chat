/** Parts of a chart that turn one way or the other with the gender. Rules: ziwei.md §3, §6, §9. */
import { DIRECTIONS, GENDERS, GENDER_UNSPECIFIED } from './data/labels'
import type { ZiweiOptions } from './options'
import type { ZiweiByDirection, ZiweiChart, ZiweiDirected } from './types'

export type Step = 1 | -1
type GenderId = 'male' | 'female'

/** Ten-year periods, 長生 and 博士: forward for yang-year men and yin-year women. */
export const decadeStep = (gender: GenderId, yearStem: number): Step =>
  (yearStem % 2 === 0) === (gender === 'male') ? 1 : -1

/** 小限: men forward, women backward, whatever the year stem. */
export const minorYearStep = (gender: GenderId): Step => (gender === 'male' ? 1 : -1)

export function byDirection<T>(
  gender: ZiweiChart['gender'],
  whenUnspecified: ZiweiOptions['unspecifiedGender'],
  stepOf: (gender: GenderId) => Step,
  compute: (step: Step) => T
): ZiweiByDirection<T> {
  const directed = (id: GenderId): ZiweiDirected<T> => {
    const step = stepOf(id)
    return {
      direction: step === 1 ? DIRECTIONS.forward : DIRECTIONS.backward,
      gender: GENDERS[id],
      value: compute(step),
    }
  }
  if (gender) return { status: 'known', ...directed(gender.id) }
  if (whenUnspecified === 'withhold') {
    return { status: 'withheld', reason: GENDER_UNSPECIFIED, value: null }
  }
  const male = directed('male')
  const female = directed('female')
  const [forward, backward] = male.direction.id === 'forward' ? [male, female] : [female, male]
  return { status: 'both', reason: GENDER_UNSPECIFIED, forward, backward }
}
