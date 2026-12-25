import { Curve } from '@/components/personal/Curve'
import { FactList, type Fact } from '@/components/personal/FactList'
import { TermList } from '@/components/personal/TermList'
import { Accordion } from '@/components/site/Accordion'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import type { LifeFacts } from '@/lib/report/facts/lifeFacts'
import styles from './life.module.css'
import { LIFE_WORDS } from './words'

interface CurvePartProps {
  locale: SiteLocale
  curve: LifeFacts['curve']
  now: LifeFacts['now']
}

/** Where somebody stands on the curve of their life today, and what comes next. */
export function CurvePart({ locale, curve, now }: CurvePartProps) {
  const w = LIFE_WORDS[locale].curve
  const next = curve?.next ?? []
  const high = next.find(({ kind }) => kind === 'high')
  const facts: Fact[] = [{ label: w.you, value: w.here(now.age, now.stage) }]
  for (const mark of next) {
    if (mark.kind === 'high') facts.push({ label: w.nextHigh, value: w.around(mark) })
    else {
      const after = high ? '' : ` ${w.climbs}`
      facts.push({ label: w.nextLow, value: `${w.around(mark)}${after && '.'}${after}` })
    }
  }
  if (now.turn) facts.push({ label: w.nextTurn, value: w.at(now.turn) })

  return (
    <Section title={w.titles[curve?.slope ?? 'none']}>
      {curve && (
        <Curve
          values={curve.values}
          alt={w.alt(curve.lastAge, curve.now)}
          axis={[0, 1 / 3, 2 / 3, 1].map((part) =>
            part ? w.age(Math.round(part * curve.lastAge)) : w.birth
          )}
          high={high && { at: high.age / curve.lastAge, label: w.age(high.age) }}
          now={curve.now === null ? undefined : { at: curve.now / curve.lastAge, label: w.now }}
        />
      )}
      <div className={styles.after}>
        <FactList items={facts} />
      </div>
      {curve && (
        <div className={styles.join}>
          <Accordion
            items={[
              {
                title: w.all,
                body: (
                  <TermList
                    items={[
                      { term: w.highs, text: w.list(curve.highs) },
                      { term: w.lows, text: w.list(curve.lows) },
                    ]}
                  />
                ),
              },
              {
                title: w.made,
                body: w.madeText.map((text) => <p key={text}>{text}</p>),
              },
            ]}
          />
        </div>
      )}
    </Section>
  )
}
