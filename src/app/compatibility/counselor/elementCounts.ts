import { ELEMENT_KEYS, type ElementKey } from '@/lib/report/facts/labels'

export type Counts = Record<ElementKey, number>

const KEY: Record<string, ElementKey> = {
  목: 'wood',
  화: 'fire',
  토: 'earth',
  금: 'metal',
  수: 'water',
  ...Object.fromEntries(ELEMENT_KEYS.map((key) => [key, key])),
}

type Pillar = { heavenlyStem?: { element?: string }; earthlyBranch?: { element?: string } }

/**
 * How many of each element a birth chart holds. The saju answer has them counted (fiveElements);
 * without that, the characters of the pillars are counted here.
 */
export function deriveCounts(saju: unknown): Counts {
  const none: Counts = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 }
  if (!saju || typeof saju !== 'object') return none
  const chart = saju as Record<string, unknown>
  const counts = { ...none }
  let any = false
  const add = (element: string | undefined, count: number) => {
    const key = element ? KEY[element] : undefined
    if (!key) return
    counts[key] += count
    any = true
  }

  const counted = chart.fiveElements
  if (counted && typeof counted === 'object') {
    for (const [element, count] of Object.entries(counted)) {
      if (typeof count === 'number') add(element, count)
    }
    if (any) return counts
  }

  const pillars = (chart.pillars ?? {}) as Record<string, Pillar | undefined>
  const all = [
    ...['year', 'month', 'day', 'time'].map((key) => pillars[key]),
    ...['yearPillar', 'monthPillar', 'dayPillar', 'timePillar', 'hourPillar'].map(
      (key) => chart[key] as Pillar | undefined
    ),
  ]
  for (const pillar of all) {
    add(pillar?.heavenlyStem?.element, 1)
    add(pillar?.earthlyBranch?.element, 1)
  }
  return any ? counts : none
}
