import { Facts } from '@/components/site/Article'
import { InkArt } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { ANIMAL_NAMES } from '@/lib/zodiacYear/animals'
import { HUB_PATH } from '@/lib/zodiacYear/paths'
import type { ZodiacYearSheet } from '@/lib/zodiacYear/types'
import { HUB } from '@/lib/zodiacYear/words/hubShared'
import { SOURCES } from '@/lib/zodiacYear/words/shared'
import { PRINTED_ADDRESS, SHEET, otherSplitYears } from '@/lib/zodiacYear/words/sheet'
import { Leaves } from './Leaves'
import { PrintButton } from './PrintButton'
import styles from './printSheet.module.css'

/** /korean-zodiac/sheet: one page of paper for a class, a library or a family table. Nothing on it is for sale. */
export function PrintSheet({
  page: { meta, facts },
  locale,
}: {
  page: ZodiacYearSheet
  locale: SiteLocale
}) {
  const w = SHEET[locale]
  const { leaves } = HUB[locale]
  const { china, korea, animal: yearAnimal } = facts.year

  return (
    <div className={styles.sheet}>
      <SitePage
        locale={locale}
        title={meta.h1[locale]}
        lead={w.lead(facts)}
        art={yearAnimal}
        intro={
          <>
            <Leaves
              locale={locale}
              leaves={[
                { day: china.first, note: leaves.china },
                { day: korea.first, note: leaves.korea },
              ]}
            />
            <div data-print-hide="">
              <PrintButton label={w.print} />
              <p className={styles.note}>{w.printNote}</p>
            </div>
          </>
        }
      >
        <Section title={w.why.title}>
          <p>{w.why.text(facts)}</p>
          <p>{w.why.rare(otherSplitYears(facts, locale))}</p>
        </Section>

        <Section title={w.family.title} lead={w.family.text}>
          <ul className={styles.family}>
            {facts.animals.map(({ animal, birthYears }) => (
              <li key={animal}>
                {/* Not lazy: a drawing that waits for the reader would be missing on paper. */}
                <InkArt name={animal} height={64} first />
                <strong>{ANIMAL_NAMES[animal][locale]}</strong>
                <p>{birthYears.join(', ')}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section title={w.customs.title}>
          <dl className={styles.customs}>
            {w.customs.items.map(({ name, text }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <div className={styles.end}>
          <Facts
            items={[
              w.moon,
              ...[SOURCES.lunarNewYear, SOURCES.seollal].map(({ href, label }) => (
                <TextLink key={href} href={href}>
                  {label[locale]}
                </TextLink>
              )),
            ]}
          />
          <Facts
            items={[
              w.free,
              <TextLink key="hub" href={HUB_PATH}>
                {PRINTED_ADDRESS}
              </TextLink>,
            ]}
          />
        </div>
      </SitePage>
    </div>
  )
}
