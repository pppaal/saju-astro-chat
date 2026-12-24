'use client'

/**
 * 'Your four signs' — the one place that explains what 'your work sign is the Rabbit' means, for somebody
 * who never heard of saju. It stands under the month (never on the first screen of a phone); the fold of a
 * day sets the day's animal beside each of the four.
 *
 * Without a birth time there are three signs, and one sentence says at what time the birth day turns
 * (dayActs.monthKey decides what is sure, nothing is decided here). Never shared.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { MonthKey } from '@/lib/calendar-engine/plain/plainTypes'
import { say, ui } from '@/lib/calendar-engine/plain/plainWords'
import { InkArt } from '@/components/site/InkArt'
import { animalArt } from '@/components/site/animalArt'
import styles from './FortuneCalendar.module.css'

export function YourSigns({ monthKey: k, locale: L }: { monthKey: MonthKey; locale: AppLocale }) {
  if (k.signs.length === 0) return null
  return (
    <section className={styles.signs} aria-labelledby="fc-signs" data-testid="your-signs">
      <h2 id="fc-signs">{say.signsTitle(k.signs.length, L)}</h2>
      <p>{ui('signsWhat', L)}</p>
      <dl>
        {k.signs.map((s) => {
          const art = animalArt(s.art)
          return (
            <div key={s.part}>
              <dt>{s.part}</dt>
              <dd>
                {art && <InkArt name={art} height={36} />}
                <b>{s.animal}</b>
                <span>{s.from}</span>
              </dd>
            </div>
          )
        })}
      </dl>
      <p>
        {k.year && `${k.year} `}
        {ui('signsHow', L)}
        {k.helpers.length === 2 && ` ${say.helperAnimals(k.helpers, L)}`}
        {k.west && ` ${say.westSigns(k.west, L)}`}
        {k.turn && ` ${k.turn}`}
      </p>
    </section>
  )
}
