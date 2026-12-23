import { Accordion } from '@/components/site/Accordion'
import { PlusMark } from '@/components/site/icons'
import type { InkArtName } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { TONES, type Reading, type Theme } from '@/lib/report/facts/themeFacts'
import styles from './report.module.css'
import { ToneMark } from './ToneMark'
import { REPORT_WORDS } from './words'

const ART: Record<string, InkArtName> = {
  self: 'key',
  love: 'rings',
  work: 'bell',
  money: 'coin',
  growth: 'sprout',
  health: 'leaf',
}

/** One thing the two systems were compared on: what is so, and folded under it why and what helps. */
function ReadingText({ locale, reading }: { locale: SiteLocale; reading: Reading }) {
  const w = REPORT_WORDS[locale].themes
  const { name, about, tone, sides, says, why } = reading
  return (
    <div className={styles.reading}>
      <h4>{name}</h4>
      {about && <p className={styles.note}>{about}</p>}
      <p>{says}</p>
      {tone && (
        <p className={styles.tone}>
          <ToneMark tone={tone} />
          {TONES[tone][locale]}
        </p>
      )}
      {(sides || why) && (
        <details className={styles.more}>
          <summary>
            {w.more(name)}
            <PlusMark />
          </summary>
          {sides && (
            <div className={styles.sides}>
              <p>
                <b>{w.saju}</b> {sides.saju}
              </p>
              <p>
                <b>{w.stars}</b> {sides.stars}
              </p>
            </div>
          )}
          {why && <p>{why}</p>}
        </details>
      )}
    </div>
  )
}

interface ThemesPartProps {
  locale: SiteLocale
  themes: readonly Theme[]
}

/** The readings, sorted by what people ask about. The first theme is open, so nobody misses the rest. */
export function ThemesPart({ locale, themes }: ThemesPartProps) {
  const w = REPORT_WORDS[locale].themes
  if (!themes.length) return null
  return (
    <Section title={w.title} lead={w.lead}>
      <Accordion
        items={themes.map(({ key, title, about, readings }, i) => ({
          id: `theme-${key}`,
          title,
          art: ART[key],
          open: i === 0,
          body: (
            <>
              <p>{about}</p>
              {readings.map((reading) => (
                <ReadingText key={reading.key} locale={locale} reading={reading} />
              ))}
            </>
          ),
        }))}
      />
    </Section>
  )
}
