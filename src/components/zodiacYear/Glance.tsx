import type { SiteLocale } from '@/components/site/links'
import type { AnimalMonth } from '@/lib/zodiacYear/types'
import { SHARED } from '@/lib/zodiacYear/words/shared'
import { markOf, monthOf, type Marks } from './marks'
import styles from './zodiacYear.module.css'

const INITIALS = 'JFMAMJJASOND'

/** The year in twelve strokes: tall is a month that goes with you. The words below say the same. */
export function Glance({
  months,
  marks,
  locale,
  best,
  easy,
}: {
  months: readonly AnimalMonth[]
  marks: Marks
  locale: SiteLocale
  /** "July, October and November" */
  best: string
  easy: string
}) {
  const w = SHARED[locale]
  return (
    <div className={styles.glance}>
      <div aria-hidden="true">
        <div className={styles.strokes}>
          {months.map(({ grade, monthAnimal }, place) => (
            <span key={monthAnimal} data-grade={grade} data-mark={markOf(place, marks)} />
          ))}
        </div>
        <div className={styles.initials}>
          {months.map((month, place) => (
            <span key={month.monthAnimal} data-mark={markOf(place, marks)}>
              {locale === 'ko' ? monthOf(month) : INITIALS[monthOf(month) - 1]}
            </span>
          ))}
        </div>
      </div>
      <p>
        <strong>{w.best}:</strong> {best}
      </p>
      <p>
        <strong>{w.easy}:</strong> {easy}
      </p>
    </div>
  )
}
