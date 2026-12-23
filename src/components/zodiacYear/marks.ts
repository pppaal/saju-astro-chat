import type { AnimalMonth, AnimalYearFacts } from '@/lib/zodiacYear/types'

/** The four months that stand out, by their place in the list: the three best, and the one to go easy. */
export interface Marks {
  best: readonly number[]
  easy: number
}

export function marksOf({ daysToUse, dayToGoEasy }: AnimalYearFacts): Marks {
  return { best: daysToUse.map(({ month }) => month), easy: dayToGoEasy.month }
}

export function markOf(place: number, { best, easy }: Marks): 'best' | 'easy' | undefined {
  if (place === easy) return 'easy'
  return best.includes(place) ? 'best' : undefined
}

/** 1 to 12: a saju month is called by the month it starts in. */
export function monthOf({ starts }: AnimalMonth): number {
  return Number(starts.newYork.day.slice(5, 7))
}
