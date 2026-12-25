import type { SiteLocale } from '@/components/site/links'
import { ELEMENT_KEYS, elementName } from '@/lib/report/facts/labels'
import styles from './coupleChart.module.css'
import { COUPLE_CHART_WORDS } from './coupleChartWords'
import { deriveCounts, type Counts } from './elementCounts'

interface CoupleElementsProps {
  sajuA?: unknown
  sajuB?: unknown
  nameA: string
  nameB: string
  locale: SiteLocale
}

/** The element there is most of, or null when nothing was counted. */
const most = (counts: Counts) => {
  const [first] = [...ELEMENT_KEYS].sort((x, y) => counts[y] - counts[x])
  return counts[first] > 0 ? first : null
}

/** The five elements of two people on one scale, so a gap on one side can be seen to be filled by the other. */
export function CoupleElements({ sajuA, sajuB, nameA, nameB, locale }: CoupleElementsProps) {
  const words = COUPLE_CHART_WORDS[locale].elements
  const people = [
    { who: 'a' as const, name: nameA, counts: deriveCounts(sajuA) },
    { who: 'b' as const, name: nameB, counts: deriveCounts(sajuB) },
  ].flatMap((person) => {
    const top = most(person.counts)
    return top ? [{ ...person, top }] : []
  })
  if (people.length === 0) return <p>{words.none}</p>

  const longest = Math.max(...people.flatMap(({ counts }) => Object.values(counts)))
  return (
    <>
      <ul className={styles.elements}>
        {ELEMENT_KEYS.map((key) => (
          <li key={key}>
            <p>
              <b>{elementName(key, locale)}</b> <span>{words.trait[key]}</span>
            </p>
            {people.map(({ who, name, counts }) => (
              <div key={who} data-who={who}>
                <span>{name}</span>
                <span aria-hidden="true">
                  {counts[key] > 0 && (
                    <span style={{ width: `${(counts[key] / longest) * 100}%` }} />
                  )}
                </span>
                <span>{counts[key]}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
      <p>
        {people
          .map(({ name, top }) => words.leans(name, elementName(top, locale), words.trait[top]))
          .join(' ')}
      </p>
    </>
  )
}
