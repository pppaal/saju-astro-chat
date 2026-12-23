import { Accordion, type AccordionItem } from '@/components/site/Accordion'
import { Meter } from '@/components/site/Article'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import type { Decade, LifeFacts, Turn } from '@/lib/report/facts/lifeFacts'
import styles from './life.module.css'
import { Timeline, type Step } from './Timeline'
import { LIFE_WORDS } from './words'

/** How much is open at once. The rest is there for whoever wants to look further. */
const DECADES = 4
const TURNS = 3

function decadeStep(decade: Decade, locale: SiteLocale): Step {
  const w = LIFE_WORDS[locale].decades
  const { from, to, years, area, name, level, now } = decade
  return {
    key: name + from,
    over: w.ages,
    when: `${from}–${to}`,
    here: now ? w.here : undefined,
    title: area,
    aside: (
      <>
        <Meter value={level} /> {w.levels[level - 1]}
      </>
    ),
    children: <p className={styles.note}>{w.years(...years, name)}</p>,
  }
}

/** Ten years at a time: what they are about and how high they lie. The years behind are folded. */
export function DecadesPart({
  locale,
  decades,
  overlap,
}: {
  locale: SiteLocale
} & Pick<LifeFacts, 'decades' | 'overlap'>) {
  const { decades: w, overlap: both } = LIFE_WORDS[locale]
  const { ahead, behind } = decades
  if (!ahead.length) return null
  const list = (some: readonly Decade[]) => (
    <Timeline steps={some.map((decade) => decadeStep(decade, locale))} />
  )
  const more: AccordionItem[] = []
  if (ahead.length > DECADES) more.push({ title: w.later, body: list(ahead.slice(DECADES)) })
  if (behind.length) more.push({ title: w.behind, body: list(behind) })
  return (
    <Section title={w.title} lead={w.lead}>
      {list(ahead.slice(0, DECADES))}
      {overlap.length > 0 && (
        <div className={styles.both}>
          <h3>{both.title}</h3>
          <ul>
            {overlap.map(({ saju, stars, text, good }) => (
              <li key={saju + stars}>
                <p className={styles.note}>{good ? both.good : both.hard}</p>
                <p>{text}</p>
                <p className={styles.note}>
                  {saju}, {stars}
                </p>
              </li>
            ))}
          </ul>
          <p className={styles.note}>{both.lead}</p>
        </div>
      )}
      {more.length > 0 && <Accordion items={more} />}
    </Section>
  )
}

/** The next points where one part of life closes and another opens. */
export function TurnsPart({
  locale,
  turns: { ahead, behind },
}: {
  locale: SiteLocale
} & Pick<LifeFacts, 'turns'>) {
  const { turns: w, curve } = LIFE_WORDS[locale]
  if (!ahead.length) return null
  const list = (some: readonly Turn[]) => (
    <Timeline
      steps={some.map(({ age, year, name, text, now }) => ({
        key: name + year,
        over: curve.age(age),
        when: String(year),
        here: now ? w.now : undefined,
        title: name,
        children: <p>{text}</p>,
      }))}
    />
  )
  const more: AccordionItem[] = []
  if (ahead.length > TURNS) more.push({ title: w.later, body: list(ahead.slice(TURNS)) })
  if (behind.length) more.push({ title: w.behind, body: list(behind) })
  return (
    <Section title={w.title} lead={w.lead}>
      {list(ahead.slice(0, TURNS))}
      {more.length > 0 && <Accordion items={more} />}
    </Section>
  )
}
