import { FactList, type Fact } from '@/components/personal/FactList'
import { Meter } from '@/components/site/Article'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import type { LifeFacts } from '@/lib/report/facts/lifeFacts'
import styles from './life.module.css'
import { LIFE_WORDS } from './words'

/** What makes things easier: colours, a direction, people, a way with money, and when to go slowly. */
export function HelpPart({ locale, help }: { locale: SiteLocale } & Pick<LifeFacts, 'help'>) {
  const w = LIFE_WORDS[locale].help
  const { colors, direction, numbers, animals, money, watch } = help
  const facts: Fact[] = []
  if (colors.length) facts.push({ label: w.colors, value: colors.join(', ') })
  if (direction) facts.push({ label: w.direction, value: direction })
  if (numbers.length) facts.push({ label: w.numbers, value: numbers.join(', ') })
  if (money) facts.push({ label: w.money, value: money })
  if (animals.length) {
    facts.push({
      label: w.people,
      value: (
        <>
          {w.born(animals)}
          <span className={styles.aside}>{w.peopleNote}</span>
        </>
      ),
    })
  }
  if (watch.length) {
    facts.push({
      label: w.watch,
      value: (
        <>
          {w.watchAt(watch)}
          <span className={styles.aside}>{w.watchNote}</span>
        </>
      ),
    })
  }
  if (!facts.length) return null
  return (
    <Section title={w.title}>
      <FactList items={facts} />
    </Section>
  )
}

/** The five talents saju looks for in a chart, the strongest first. */
export function StrengthsPart({
  locale,
  strengths,
  strongest,
}: { locale: SiteLocale } & Pick<LifeFacts, 'strengths' | 'strongest'>) {
  const w = LIFE_WORDS[locale].strengths
  if (!strongest.length) return null
  const most = Math.max(...strengths.map(({ count }) => count))
  return (
    <Section title={w.title} lead={w.strongest(strongest)}>
      <FactList
        items={strengths.map(({ key, name, count }) => ({
          label: name,
          value: (
            <>
              <Meter value={count} of={Math.max(4, most)} />
              <span className={styles.aside}>{w.about[key]}</span>
            </>
          ),
        }))}
      />
      <p className={styles.note}>{w.count}</p>
    </Section>
  )
}
